import "server-only";
import type { Prisma, TenantTx } from "@nexus/db";
import { inTenant, type ServerContext } from "@/server/context";
import type { Blocked, ConflictContext, Slot } from "./conflicts";
import { addDays, formatInstant, parisParts, parisToInstant, weeksBetween, weekStart } from "./dates";
import { changeKindLabels } from "./labels";
import type { ChangeView, DayInfo, SessionView, WeekFilters } from "./types";

export const MANAGER_ROLES = ["responsable-edt", "administrateur"] as const;

export function isManager(ctx: Pick<ServerContext, "role">): boolean {
  return (MANAGER_ROLES as readonly string[]).includes(ctx.role);
}

/** Chef de département : valide la première publication et les changements au-delà du seuil. */
export function isChief(ctx: Pick<ServerContext, "role">): boolean {
  return ctx.role === "chef-departement";
}

/** Peut lancer et suivre une génération (responsable de l'emploi du temps, chef de département). */
export function canGenerate(ctx: Pick<ServerContext, "role">): boolean {
  return isManager(ctx) || isChief(ctx);
}

/** Peut consulter les brouillons, leur rapport et leur comparaison (lecture seule hors responsable). */
export function canReadDrafts(ctx: Pick<ServerContext, "role">): boolean {
  return canGenerate(ctx) || ctx.role === "responsable-formation" || ctx.role === "direction";
}

/** Rôles qui voient tous les plannings (groupes, salles, département) et peuvent s'y abonner. */
export function seesAllPlannings(ctx: Pick<ServerContext, "role">): boolean {
  return canReadDrafts(ctx) || ctx.role === "gestionnaire" || ctx.role === "secretariat";
}

/** Seuil par défaut de séances publiées déplacées avant validation du chef (réglage « rules », champ moveValidationThreshold). */
export const DEFAULT_MOVE_THRESHOLD = 10;

/** Seuil de déplacements d'un planning publié au-delà duquel le chef de département doit valider (réglage du département, sinon de l'établissement). */
export async function loadMoveThreshold(tx: TenantTx, org: string, departmentId: string): Promise<number> {
  const rows = await tx.organizationSetting.findMany({ where: { organizationId: org, key: "rules", scopeId: { in: [departmentId, org] } } });
  const ordered = [...rows.filter((r) => r.scopeId === departmentId), ...rows.filter((r) => r.scopeId !== departmentId)];
  for (const r of ordered) {
    const v = (r.value as { moveValidationThreshold?: unknown } | null)?.moveValidationThreshold;
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) return v;
  }
  return DEFAULT_MOVE_THRESHOLD;
}

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
const dateOnly = (d: Date) => d.toISOString().slice(0, 10);

// ---------------------------------------------------------------- Conversion des séances

export const sessionInclude = {
  course: { select: { id: true, code: true, title: true } },
  room: { select: { id: true, code: true, name: true, building: true } },
  groups: { include: { group: { select: { id: true, name: true } } } },
  teachers: { include: { teacher: { select: { id: true, firstName: true, lastName: true } } } },
  changes: { orderBy: { createdAt: "desc" }, take: 10, include: { author: { select: { firstName: true, lastName: true } } } },
  equipmentNeeds: { include: { category: { select: { name: true } } }, orderBy: { deadline: "asc" } },
} satisfies Prisma.SessionInclude;

type SessionRow = Prisma.SessionGetPayload<{ include: typeof sessionInclude }>;

/** Résume l'état avant ou après d'un changement (JSON libre) en phrase lisible. */
export function summarizeState(value: unknown): string {
  if (value == null) return "—";
  if (typeof value !== "object") return String(value);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if ((k === "startsAt" || k === "endsAt") && typeof v === "string" && !Number.isNaN(Date.parse(v))) {
      parts.push(`${k === "startsAt" ? "début" : "fin"} : ${formatInstant(new Date(v))}`);
    } else if (k === "room" || k === "roomId" || k === "roomName") {
      parts.push(`salle : ${String(v ?? "aucune")}`);
    } else {
      parts.push(`${k} : ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
    }
  }
  return parts.join(" ; ") || "—";
}

export function toSessionView(row: SessionRow): SessionView {
  const s = parisParts(row.startsAt);
  const e = parisParts(row.endsAt);
  const cancelled = row.status === "ANNULEE" || row.changes.some((c) => c.kind === "ANNULATION");
  const changes: ChangeView[] = row.changes.map((c) => ({
    id: c.id,
    kind: c.kind,
    reason: c.reason,
    author: c.author ? fullName(c.author) : null,
    createdAt: c.createdAt.toISOString(),
    notified: c.notifiedAt != null,
    before: summarizeState(c.before),
    after: summarizeState(c.after),
  }));
  return {
    id: row.id,
    courseId: row.course.id,
    courseCode: row.course.code,
    courseTitle: row.course.title,
    kind: row.kind,
    status: row.status,
    draftId: row.draftId,
    ymd: s.ymd,
    startMinute: s.minute,
    endMinute: e.ymd === s.ymd ? e.minute : 24 * 60,
    room: row.room ? { id: row.room.id, code: row.room.code, name: row.room.name, building: row.room.building } : null,
    groups: row.groups.map((g) => ({ id: g.group.id, name: g.group.name })),
    teachers: row.teachers.map((t) => ({ id: t.teacher.id, name: fullName(t.teacher) })),
    cancelled,
    moved: row.changes.some((c) => c.kind === "DEPLACEMENT"),
    modified: row.changes.some((c) => ["MODIFICATION", "CHANGEMENT_SALLE", "CHANGEMENT_ENSEIGNANT"].includes(c.kind)),
    note: row.note,
    version: row.updatedAt.toISOString(),
    coursePageId: row.coursePageId,
    equipmentNeeds: row.equipmentNeeds.map((n) => ({
      id: n.id,
      categoryName: n.category.name,
      quantityPerStudent: n.quantityPerStudent,
      deadline: n.deadline.toISOString(),
      instruction: n.instruction,
    })),
    pendingMove: null,
    changes,
  };
}

// ---------------------------------------------------------------- Référentiels de filtres

export interface FilterOptions {
  groups: { id: string; name: string; parentId: string | null; kind: string }[];
  rooms: { id: string; name: string; capacity: number }[];
  teachers: { id: string; name: string }[];
}

export function getFilterOptions(ctx: ServerContext): Promise<FilterOptions> {
  return inTenant(ctx, async (tx) => {
    const [groups, rooms, teachers] = await Promise.all([
      tx.group.findMany({
        where: { organizationId: ctx.organizationId, academicYear: { current: true } },
        select: { id: true, name: true, parentId: true, kind: true },
        orderBy: [{ name: "asc" }],
      }),
      tx.room.findMany({ where: { organizationId: ctx.organizationId, active: true }, select: { id: true, name: true, capacity: true }, orderBy: { name: "asc" } }),
      tx.user.findMany({
        where: { organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } },
        select: { id: true, firstName: true, lastName: true },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
    ]);
    return { groups, rooms, teachers: teachers.map((t) => ({ id: t.id, name: fullName(t) })) };
  });
}

/** Jour (AAAA-MM-JJ, Paris) d'une séance visible : sert à ouvrir la bonne semaine depuis un lien `?seance=`. */
export function findSessionDay(ctx: ServerContext, sessionId: string, draftId?: string): Promise<string | null> {
  return inTenant(ctx, async (tx) => {
    const row = await tx.session.findFirst({
      where: {
        id: sessionId,
        organizationId: ctx.organizationId,
        ...(draftId ? { draftId } : { status: { in: ["PUBLIEE", "ANNULEE"] }, OR: [{ draftId: null }, { draft: { status: "PUBLIE" } }] }),
      },
      select: { startsAt: true },
    });
    return row ? parisParts(row.startsAt).ymd : null;
  });
}

/** Départements de l'établissement (abonnement ICS d'un département). */
export function getDepartments(ctx: ServerContext): Promise<{ id: string; name: string }[]> {
  return inTenant(ctx, (tx) => tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true, name: true }, orderBy: { name: "asc" } }));
}

/** Groupes de l'étudiant (promotion, TD, TP) pour l'année en cours. */
export function getOwnGroupIds(ctx: ServerContext): Promise<string[]> {
  return inTenant(ctx, async (tx) => {
    const rows = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, academicYear: { current: true } } },
      select: { groupId: true },
    });
    return rows.map((r) => r.groupId);
  });
}

function withAncestors(ids: string[], groups: FilterOptions["groups"]): string[] {
  const parent = new Map(groups.map((g) => [g.id, g.parentId]));
  const out = new Set(ids);
  for (const id of ids) {
    let cur = parent.get(id) ?? null;
    while (cur && !out.has(cur)) {
      out.add(cur);
      cur = parent.get(cur) ?? null;
    }
  }
  return [...out];
}

// ---------------------------------------------------------------- Semaine

export interface WeekData {
  monday: string;
  sessions: SessionView[];
  days: DayInfo[];
  /** Texte d'information sur la semaine en entreprise, le cas échéant. */
  enterpriseNotice: string | null;
  /** Numéro de semaine dans le semestre (« formation »), distinct de la semaine civile. */
  trainingWeek: { period: string; number: number } | null;
  /** Une publication existe-t-elle pour cette sélection ? */
  anyPublished: boolean;
  nextSession: { ymd: string; minute: number } | null;
  firstSessionYmd: string | null;
  /** Aucun groupe pour un étudiant. */
  noGroup: boolean;
}

export interface WeekQuery {
  monday: string;
  filters: WeekFilters;
  /** Vide les restrictions personnelles (enseignant : toutes les séances). */
  all?: boolean;
  /** Brouillon à afficher (éditeur) au lieu du planning publié. */
  draftId?: string;
}

export function loadWeek(ctx: ServerContext, q: WeekQuery): Promise<WeekData> {
  return inTenant(ctx, async (tx) => {
    const org = ctx.organizationId;
    const options = await getFilterOptionsTx(tx, org);
    const manager = isManager(ctx);
    const filters = { ...q.filters };

    // Restrictions selon le rôle.
    let groupIds: string[] | null = filters.groupe ? withAncestors([filters.groupe], options.groups) : null;
    let teacherId: string | null = filters.enseignant ?? null;
    let roomId: string | null = filters.salle ?? null;
    let noGroup = false;

    if (!manager && ctx.role === "etudiant") {
      const own = await tx.enrollmentGroup.findMany({
        where: { organizationId: org, enrollment: { studentId: ctx.userId, academicYear: { current: true } } },
        select: { groupId: true },
      });
      const ownIds = own.map((r) => r.groupId);
      noGroup = ownIds.length === 0;
      groupIds = filters.groupe && ownIds.includes(filters.groupe) ? withAncestors([filters.groupe], options.groups) : ownIds;
      teacherId = null;
      roomId = null;
    } else if (!manager && ctx.role === "enseignant" && !q.all && !filters.groupe && !filters.enseignant && !filters.salle) {
      teacherId = ctx.userId;
    }

    const start = parisToInstant(q.monday, 0);
    const end = parisToInstant(addDays(q.monday, 7), 0);

    const baseWhere: Prisma.SessionWhereInput = {
      organizationId: org,
      ...(q.draftId
        ? { draftId: q.draftId }
        : { status: { in: ["PUBLIEE", "ANNULEE"] }, OR: [{ draftId: null }, { draft: { status: "PUBLIE" } }] }),
      ...(groupIds ? { groups: { some: { groupId: { in: groupIds } } } } : {}),
      ...(teacherId ? { teachers: { some: { teacherId } } } : {}),
      ...(roomId ? { roomId } : {}),
      ...(filters.type ? { kind: filters.type as never } : {}),
    };

    const [rows, anyPublishedCount, next, first] = await Promise.all([
      noGroup ? Promise.resolve([]) : tx.session.findMany({ where: { ...baseWhere, startsAt: { gte: start, lt: end } }, include: sessionInclude, orderBy: { startsAt: "asc" } }),
      tx.session.count({ where: { organizationId: org, ...(q.draftId ? { draftId: q.draftId } : { status: { in: ["PUBLIEE", "ANNULEE"] }, OR: [{ draftId: null }, { draft: { status: "PUBLIE" } }] }) } }),
      noGroup ? Promise.resolve(null) : tx.session.findFirst({ where: { ...baseWhere, startsAt: { gte: end } }, orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
      noGroup ? Promise.resolve(null) : tx.session.findFirst({ where: baseWhere, orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
    ]);

    // Calendrier : jours fériés, fermetures, semaines en entreprise.
    const sunday = addDays(q.monday, 6);
    const events = await tx.calendarEvent.findMany({
      where: {
        organizationId: org,
        startsOn: { lte: new Date(`${sunday}T00:00:00Z`) },
        endsOn: { gte: new Date(`${q.monday}T00:00:00Z`) },
        ...(groupIds ? { OR: [{ groupId: null }, { groupId: { in: groupIds } }] } : {}),
      },
      include: { group: { select: { name: true } } },
    });
    const kindText: Record<string, string> = {
      FERIE: "Jour férié",
      VACANCES: "Vacances",
      FERMETURE: "Fermeture de l’établissement",
      EXAMEN: "Période d’examens",
      SEMAINE_ENTREPRISE: "Semaine en entreprise",
      AUTRE: "Événement",
    };
    const days: DayInfo[] = Array.from({ length: 7 }, (_, i) => ({ ymd: addDays(q.monday, i), notices: [] }));
    const enterprise = new Set<string>();
    for (const ev of events) {
      const from = dateOnly(ev.startsOn);
      const to = dateOnly(ev.endsOn);
      const label = `${kindText[ev.kind] ?? "Événement"} : ${ev.title}${ev.group ? ` (${ev.group.name})` : ""}`;
      if (ev.kind === "SEMAINE_ENTREPRISE") enterprise.add(`Semaine en entreprise${ev.group ? ` pour ${ev.group.name}` : ""} (du ${from.split("-").reverse().join("/")} au ${to.split("-").reverse().join("/")}).`);
      for (const d of days) if (d.ymd >= from && d.ymd <= to) d.notices.push(label);
    }

    // Semaine de formation : rang dans le semestre qui contient le lundi.
    const period = await tx.period.findFirst({
      where: { organizationId: org, startsOn: { lte: new Date(`${sunday}T00:00:00Z`) }, endsOn: { gte: new Date(`${q.monday}T00:00:00Z`) } },
      orderBy: { startsOn: "desc" },
      select: { code: true, startsOn: true },
    });

    const views = rows.map(toSessionView);
    if (manager || isChief(ctx)) await attachPendingMoves(tx, org, views);
    return {
      monday: q.monday,
      sessions: views,
      days,
      enterpriseNotice: enterprise.size ? [...enterprise].join(" ") : null,
      trainingWeek: period ? { period: period.code, number: weeksBetween(weekStart(dateOnly(period.startsOn)), q.monday) + 1 } : null,
      anyPublished: anyPublishedCount > 0,
      nextSession: next ? parisParts(next.startsAt) : null,
      firstSessionYmd: first ? parisParts(first.startsAt).ymd : null,
      noGroup,
    };
  });
}

/**
 * Demandes de validation de déplacement en attente (séance publiée, au-delà du seuil) : une demande est
 * en attente tant qu'aucune validation du chef ne la référence (journal d'audit, requestId).
 */
async function attachPendingMoves(tx: TenantTx, org: string, views: SessionView[]): Promise<void> {
  const ids = views.filter((v) => v.status === "PUBLIEE").map((v) => v.id);
  if (!ids.length) return;
  const requests = await tx.auditLog.findMany({
    where: { organizationId: org, action: "session.move.validation-requested", entityType: "Session", entityId: { in: ids } },
    orderBy: { createdAt: "desc" },
  });
  for (const r of requests) {
    const view = views.find((v) => v.id === r.entityId);
    if (!view || view.pendingMove) continue;
    const answered = await tx.auditLog.count({
      where: { organizationId: org, action: { in: ["session.move.validated", "session.move.refused", "session.move"] }, entityId: r.entityId, createdAt: { gte: r.createdAt } },
    });
    if (answered) continue;
    const d = asObj(r.details);
    view.pendingMove = {
      requestId: r.id,
      startsAt: str(d.startsAt),
      endsAt: str(d.endsAt),
      roomId: typeof d.roomId === "string" ? d.roomId : null,
      roomName: typeof d.roomName === "string" ? d.roomName : null,
      reason: str(d.reason),
    };
  }
}

async function getFilterOptionsTx(tx: TenantTx, org: string) {
  const groups = await tx.group.findMany({
    where: { organizationId: org, academicYear: { current: true } },
    select: { id: true, name: true, parentId: true, kind: true },
  });
  return { groups };
}

// ---------------------------------------------------------------- Brouillons

export interface DraftSummary {
  id: string;
  version: number;
  status: string;
  seed: number;
  solverVersion: string;
  periodCode: string;
  departmentId: string;
  departmentName: string;
  author: string | null;
  createdAt: string;
  publishedAt: string | null;
  sessionCount: number;
  report: NormalizedReport;
  indicators: Record<string, number>;
  job: { id: string; params?: GenerationParams; startedAt: string | null } | null;
  failure: string | null;
}

export interface GenerationParams {
  mode: string;
  seconds: number;
  profile: string;
  seed: number;
}

export interface NormalizedReport {
  /** null : jamais vérifié. */
  conforme: boolean | null;
  source: "solveur" | "ancien" | "aucun";
  hardViolations: number;
  softViolations: number;
  regles: { regle: string; libelle: string; nature: string; verifiee: number; violations: number }[];
  violations: { regle: string; message: string; seances: string[] }[];
  warnings: string[];
  nonPlacees: { id: string; label: string }[];
  derogations: { sessionId: string; label: string; rule: string; reason: string; author: string; at: string }[];
  ignoredConstraints: string[];
  fingerprint: string | null;
  stale: boolean;
  explication: { message: string; minimal: boolean; conflit: { regle: string; libelle: string }[] } | null;
  criteres: { contrainte: string; libelle: string; palier: number; poids: number; valeur: number; penalite: number }[];
}

const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);

/** Lit le rapport JSON d'un brouillon, qu'il vienne du service de calcul ou des données de démonstration. */
export function normalizeReport(raw: unknown): NormalizedReport {
  const r = asObj(raw);
  const hasSolver = Array.isArray(r.regles);
  const hasLegacy = "hardViolations" in r || "softViolations" in r;
  const regles = asArr(r.regles).map((x) => {
    const o = asObj(x);
    return { regle: str(o.regle), libelle: str(o.libelle), nature: str(o.nature), verifiee: num(o.verifiee), violations: num(o.violations) };
  });
  const violations = asArr(r.violations).map((x) => {
    const o = asObj(x);
    return { regle: str(o.regle), message: str(o.message), seances: asArr(o.seances).map(String) };
  });
  const hard = hasSolver ? regles.filter((x) => x.nature === "dure").reduce((a, x) => a + x.violations, 0) : num(r.hardViolations);
  const soft = hasSolver ? regles.filter((x) => x.nature !== "dure").reduce((a, x) => a + x.violations, 0) : num(r.softViolations);
  const expl = asObj(r.explication);
  return {
    conforme: hasSolver ? (typeof r.conforme === "boolean" ? r.conforme : hard === 0) : hasLegacy ? hard === 0 : null,
    source: hasSolver ? "solveur" : hasLegacy ? "ancien" : "aucun",
    hardViolations: hard,
    softViolations: soft,
    regles,
    violations,
    warnings: asArr(r.warnings).map(String),
    nonPlacees: asArr(r.nonPlacees).map((x) => {
      const o = asObj(x);
      return { id: str(o.id), label: str(o.label, str(o.id)) };
    }),
    derogations: asArr(r.derogations).map((x) => {
      const o = asObj(x);
      return { sessionId: str(o.sessionId), label: str(o.label), rule: str(o.rule), reason: str(o.reason), author: str(o.author), at: str(o.at) };
    }),
    ignoredConstraints: asArr(r.ignoredConstraints).map(String),
    fingerprint: typeof r.fingerprint === "string" ? r.fingerprint : null,
    stale: r.stale === true,
    explication: r.explication
      ? { message: str(expl.message), minimal: expl.minimal === true, conflit: asArr(expl.conflit).map((c) => ({ regle: str(asObj(c).regle), libelle: str(asObj(c).libelle) })) }
      : null,
    criteres: asArr(r.criteres).map((x) => {
      const o = asObj(x);
      return { contrainte: str(o.contrainte), libelle: str(o.libelle), palier: num(o.palier), poids: num(o.poids), valeur: num(o.valeur), penalite: num(o.penalite) };
    }),
  };
}

function numericRecord(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(asObj(v))) if (typeof x === "number") out[k] = x;
  return out;
}

export function loadDrafts(ctx: ServerContext): Promise<DraftSummary[]> {
  return inTenant(ctx, async (tx) => {
    const [drafts, departments] = await Promise.all([
      tx.timetableDraft.findMany({
        where: { organizationId: ctx.organizationId },
        include: { period: { select: { code: true } }, createdBy: { select: { firstName: true, lastName: true } }, _count: { select: { sessions: true } } },
        orderBy: [{ createdAt: "desc" }],
      }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, name: true } }),
    ]);
    const dep = new Map(departments.map((d) => [d.id, d.name]));
    return drafts.map((d) => {
      const ind = asObj(d.indicators);
      const job = asObj(ind.job);
      const report = normalizeReport(d.verificationReport);
      return {
        id: d.id,
        version: d.version,
        status: d.status,
        seed: d.seed,
        solverVersion: d.solverVersion,
        periodCode: d.period.code,
        departmentId: d.departmentId,
        departmentName: dep.get(d.departmentId) ?? "Département",
        author: d.createdBy ? fullName(d.createdBy) : null,
        createdAt: d.createdAt.toISOString(),
        publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
        sessionCount: d._count.sessions,
        report,
        indicators: numericRecord(ind),
        job: typeof job.id === "string" ? { id: job.id, params: job.params as GenerationParams | undefined, startedAt: typeof job.startedAt === "string" ? job.startedAt : null } : null,
        failure: typeof ind.failure === "string" ? ind.failure : null,
      };
    });
  });
}

export async function loadDraft(ctx: ServerContext, id: string): Promise<DraftSummary | null> {
  const all = await loadDrafts(ctx);
  return all.find((d) => d.id === id) ?? null;
}

export interface PeriodOption {
  id: string;
  label: string;
  departmentId: string;
  departmentName: string;
  academicYearId: string;
}

/** Départements et semestres sur lesquels lancer une génération. */
export function loadGenerationScopes(ctx: ServerContext): Promise<PeriodOption[]> {
  return inTenant(ctx, async (tx) => {
    const [periods, deps] = await Promise.all([
      tx.period.findMany({
        where: { organizationId: ctx.organizationId, academicYear: { current: true } },
        include: { academicYear: { select: { id: true, label: true } } },
        orderBy: { startsOn: "asc" },
      }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return deps.flatMap((d) =>
      periods.map((p) => ({
        id: `${d.id}|${p.id}`,
        label: `${d.name}, semestre ${p.code} (${p.academicYear.label})`,
        departmentId: d.id,
        departmentName: d.name,
        academicYearId: p.academicYear.id,
      })),
    );
  });
}

// ---------------------------------------------------------------- Contrôle de règles (éditeur)

/** Données nécessaires au contrôle des conflits autour d'une plage horaire. */
export async function loadConflictInputs(
  tx: TenantTx,
  args: { organizationId: string; draftId: string | null; departmentId: string; start: Date; end: Date },
): Promise<{ context: ConflictContext; others: Slot[] }> {
  const org = args.organizationId;
  const dayStart = parisToInstant(parisParts(args.start).ymd, 0);
  const dayEnd = parisToInstant(addDays(parisParts(args.end).ymd, 1), 0);
  const [groups, headcounts, rooms, teachers, sessions, bookings, events] = await Promise.all([
    tx.group.findMany({ where: { organizationId: org }, select: { id: true, name: true, parentId: true } }),
    tx.enrollmentGroup.groupBy({ by: ["groupId"], where: { organizationId: org }, _count: { _all: true } }),
    tx.room.findMany({ where: { organizationId: org }, select: { id: true, name: true, capacity: true } }),
    tx.user.findMany({ where: { organizationId: org, teacherProfile: { isNot: null } }, select: { id: true, firstName: true, lastName: true } }),
    tx.session.findMany({
      where: {
        organizationId: org,
        status: { not: "ANNULEE" },
        startsAt: { lt: args.end },
        endsAt: { gt: args.start },
        OR: [
          ...(args.draftId ? [{ draftId: args.draftId }] : []),
          { draftId: null, status: "PUBLIEE" as const },
          { departmentId: { not: args.departmentId }, status: "PUBLIEE" as const },
        ],
      },
      include: { course: { select: { title: true } }, groups: { select: { groupId: true } }, teachers: { select: { teacherId: true } } },
    }),
    tx.roomBooking.findMany({ where: { organizationId: org, status: "CONFIRMEE", startsAt: { lt: args.end }, endsAt: { gt: args.start } } }),
    tx.calendarEvent.findMany({
      where: { organizationId: org, blocksSessions: true, startsOn: { lte: dayEnd }, endsOn: { gte: dayStart } },
    }),
  ]);
  const count = new Map(headcounts.map((h) => [h.groupId, h._count._all]));
  const context: ConflictContext = {
    groups: Object.fromEntries(groups.map((g) => [g.id, { id: g.id, name: g.name, parentId: g.parentId, headcount: count.get(g.id) ?? 0 }])),
    rooms: Object.fromEntries(rooms.map((r) => [r.id, { id: r.id, name: r.name, capacity: r.capacity }])),
    teachers: Object.fromEntries(teachers.map((t) => [t.id, fullName(t)])),
    blocked: [
      ...bookings.map<Blocked>((b) => ({ kind: "reservation", label: b.purpose, start: b.startsAt.getTime(), end: b.endsAt.getTime(), roomId: b.roomId })),
      ...events.map<Blocked>((e) => ({
        kind: "calendrier",
        label: e.title,
        start: parisToInstant(dateOnly(e.startsOn), 0).getTime(),
        end: parisToInstant(addDays(dateOnly(e.endsOn), 1), 0).getTime(),
        ...(e.groupId ? { groupIds: [e.groupId] } : {}),
      })),
    ],
  };
  const others: Slot[] = sessions.map((s) => ({
    id: s.id,
    label: s.course.title,
    start: s.startsAt.getTime(),
    end: s.endsAt.getTime(),
    roomId: s.roomId,
    teacherIds: s.teachers.map((t) => t.teacherId),
    groupIds: s.groups.map((g) => g.groupId),
  }));
  return { context, others };
}

// ---------------------------------------------------------------- Journal des changements

export interface ChangeLogRow {
  id: string;
  createdAt: string;
  kind: string;
  kindLabel: string;
  sessionLabel: string;
  sessionDay: string;
  before: string;
  after: string;
  author: string | null;
  reason: string | null;
  notified: boolean;
}

export function loadChangeLog(ctx: ServerContext, limit = 200): Promise<ChangeLogRow[]> {
  return inTenant(ctx, async (tx) => {
    const manager = isManager(ctx);
    let sessionFilter: Prisma.SessionWhereInput = {};
    if (!manager && ctx.role === "enseignant") sessionFilter = { teachers: { some: { teacherId: ctx.userId } } };
    if (!manager && ctx.role === "etudiant") {
      const own = await tx.enrollmentGroup.findMany({
        where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, academicYear: { current: true } } },
        select: { groupId: true },
      });
      sessionFilter = { groups: { some: { groupId: { in: own.map((o) => o.groupId) } } } };
    }
    const rows = await tx.sessionChange.findMany({
      where: { organizationId: ctx.organizationId, session: sessionFilter },
      include: { author: { select: { firstName: true, lastName: true } }, session: { include: { course: { select: { title: true } } } } },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map((c) => {
      const p = parisParts(c.session.startsAt);
      return {
        id: c.id,
        createdAt: c.createdAt.toISOString(),
        kind: c.kind,
        kindLabel: changeKindLabels[c.kind] ?? c.kind,
        sessionLabel: `${c.session.course.title}, ${c.session.kind}`,
        sessionDay: p.ymd,
        before: summarizeState(c.before),
        after: summarizeState(c.after),
        author: manager && c.author ? fullName(c.author) : null,
        reason: c.reason,
        notified: c.notifiedAt != null,
      };
    });
  });
}

// ---------------------------------------------------------------- Comparaison de brouillons

export interface DraftSessionKeyRow {
  key: string;
  label: string;
  startsAt: string;
  endsAt: string;
  room: string;
  teachers: string;
  groups: string;
}

export function loadDraftSessionRows(ctx: ServerContext, draftId: string): Promise<DraftSessionKeyRow[]> {
  return inTenant(ctx, async (tx) => {
    const rows = await tx.session.findMany({
      where: { organizationId: ctx.organizationId, draftId },
      include: sessionInclude,
      orderBy: { startsAt: "asc" },
    });
    const counters = new Map<string, number>();
    return rows.map((r) => {
      const groups = r.groups.map((g) => g.group.name).sort().join(" + ");
      const base = `${r.course.code}|${r.kind}|${groups}`;
      const n = (counters.get(base) ?? 0) + 1;
      counters.set(base, n);
      return {
        key: `${base}|${n}`,
        label: `${r.course.title}, ${r.kind}, ${groups || "sans groupe"} (séance ${n})`,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        room: r.room?.name ?? "",
        teachers: r.teachers.map((t) => fullName(t.teacher)).sort().join(", "),
        groups,
      };
    });
  });
}

/** Début de semaine contenant la première séance d'un brouillon (pour ouvrir l'éditeur sur du contenu). */
export function firstWeekOfDraft(ctx: ServerContext, draftId: string): Promise<string | null> {
  return inTenant(ctx, async (tx) => {
    const s = await tx.session.findFirst({ where: { organizationId: ctx.organizationId, draftId }, orderBy: { startsAt: "asc" }, select: { startsAt: true } });
    return s ? weekStart(parisParts(s.startsAt).ymd) : null;
  });
}

/** Matières de l'année en cours : choix de l'ajout manuel d'une séance. */
export function loadCourseChoices(ctx: ServerContext): Promise<{ id: string; label: string }[]> {
  return inTenant(ctx, async (tx) => {
    const rows = await tx.course.findMany({
      where: { organizationId: ctx.organizationId, academicYear: { current: true } },
      select: { id: true, code: true, title: true },
      orderBy: { code: "asc" },
    });
    return rows.map((c) => ({ id: c.id, label: `${c.code} ${c.title}` }));
  });
}
