import "server-only";
import type { Prisma, TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import {
  ACCEPTED_STATUSES, availableActions, deadlineOf, latenessDays, statusLabel, statusTone, type CAction, type CStatus, type Plage,
} from "../lib/constraint-workflow";
import {
  blockedCells, countTeachingWeeks, estimateImpact, type CourseLoad, type ImpactConstraint, type ImpactResult, type Thresholds,
} from "../lib/impact";
import { CONSTRAINT_KIND_LABEL, CONSTRAINT_SCOPE_LABEL, DECISION_OUTCOME_LABEL, SESSION_KIND_LABEL, describeRange, personName } from "../lib/labels";
import type { CircuitSettings } from "../lib/settings";
import { loadScope, loadSettings, type ModuleSettings, type Scope } from "./scope";

export interface PeriodInfo {
  id: string;
  code: string;
  startsOn: Date;
  endsOn: Date;
  weeks: number;
}

export interface AcceptedConstraint {
  id: string;
  periodId: string | null;
  scope: string;
  constraint: ImpactConstraint;
}

export interface ImpactEnv {
  settings: ModuleSettings;
  periods: Map<string, PeriodInfo>;
  defaultPeriodId: string | null;
  loads: Map<string, CourseLoad[]>;
  accepted: Map<string, AcceptedConstraint[]>;
}

export function thresholdsOf(c: CircuitSettings): Thresholds {
  return { twoLevels: c.circuit === "RESPONSABLE_PUIS_CHEF", seuilHeures: c.seuilHeures, seuilPourcent: c.seuilPourcent, seuilJoursEntiers: c.seuilJoursEntiers };
}

export interface ConstraintRow {
  id: string;
  teacherId: string;
  periodId: string | null;
  kind: string;
  recurrence: string;
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
  value: number | null;
  startsOn: Date | null;
  endsOn: Date | null;
  scope?: string;
  courseId?: string | null;
  sessionKind?: string | null;
  status?: string;
  retainedWeekdays?: number[];
  retainedStartMinute?: number | null;
  retainedEndMinute?: number | null;
}

/** Plage qui compte pour la génération : la plage retenue quand la décision est partielle, sinon la demande. */
export function effectivePlage(c: ConstraintRow): Plage {
  if (c.status === "PARTIELLE" && (c.retainedWeekdays?.length || c.retainedStartMinute != null || c.retainedEndMinute != null)) {
    return { weekdays: c.retainedWeekdays ?? [], startMinute: c.retainedStartMinute ?? null, endMinute: c.retainedEndMinute ?? null };
  }
  return { weekdays: c.weekdays, startMinute: c.startMinute, endMinute: c.endMinute };
}

export const toImpactConstraint = (c: ConstraintRow): ImpactConstraint => {
  const p = effectivePlage(c);
  return { kind: c.kind, recurrence: c.recurrence, weekdays: p.weekdays, startMinute: p.startMinute, endMinute: p.endMinute, value: c.value, startsOn: c.startsOn, endsOn: c.endsOn };
};

/** Données communes au calcul d'impact : périodes, vacances, séances à placer par enseignant, contraintes acceptées. */
export async function loadImpactEnv(tx: TenantTx, ctx: ServerContext, scope: Scope, settings: ModuleSettings, teacherIds: string[]): Promise<ImpactEnv> {
  const periods = new Map<string, PeriodInfo>();
  let defaultPeriodId: string | null = null;
  if (scope.year) {
    const [ps, events] = await Promise.all([
      tx.period.findMany({ where: { organizationId: ctx.organizationId, academicYearId: scope.year.id }, orderBy: { number: "asc" } }),
      tx.calendarEvent.findMany({ where: { organizationId: ctx.organizationId, academicYearId: scope.year.id, blocksSessions: true, groupId: null }, select: { startsOn: true, endsOn: true } }),
    ]);
    for (const p of ps) periods.set(p.id, { id: p.id, code: p.code, startsOn: p.startsOn, endsOn: p.endsOn, weeks: countTeachingWeeks(p.startsOn, p.endsOn, events) });
    defaultPeriodId = ps[0]?.id ?? null;
  }
  const staff = teacherIds.length
    ? await tx.courseStaff.findMany({
        where: { organizationId: ctx.organizationId, teacherId: { in: teacherIds }, course: { academicYearId: scope.year?.id, status: { not: "HORS_SERVICE" } } },
        select: { teacherId: true, hoursCm: true, hoursTd: true, hoursTp: true, hoursPtut: true, course: { select: { id: true, code: true, title: true, periodId: true, sessionMinutes: true } } },
      })
    : [];
  const loads = new Map<string, CourseLoad[]>();
  for (const s of staff) {
    const perSession = s.course.sessionMinutes / 60;
    const byKind = { CM: s.hoursCm / perSession, TD: s.hoursTd / perSession, TP: s.hoursTp / perSession, PTUT: s.hoursPtut / perSession };
    const sessions = Math.ceil((s.hoursCm + s.hoursTd + s.hoursTp + s.hoursPtut) / perSession);
    const key = `${s.teacherId}:${s.course.periodId}`;
    loads.set(key, [...(loads.get(key) ?? []), { courseId: s.course.id, code: s.course.code, title: s.course.title, sessions, byKind }]);
  }
  const acceptedRows = teacherIds.length
    ? await tx.teacherConstraint.findMany({ where: { organizationId: ctx.organizationId, teacherId: { in: teacherIds }, status: { in: ACCEPTED_STATUSES } } })
    : [];
  const accepted = new Map<string, AcceptedConstraint[]>();
  for (const r of acceptedRows) accepted.set(r.teacherId, [...(accepted.get(r.teacherId) ?? []), { id: r.id, periodId: r.periodId, scope: r.scope, constraint: toImpactConstraint(r) }]);
  return { settings, periods, defaultPeriodId, loads, accepted };
}

/** Séances à placer touchées par la portée de la contrainte : une matière, un type de séance, ou tout. */
function loadsInScope(loads: CourseLoad[], c: ConstraintRow): CourseLoad[] {
  if (c.scope === "MATIERE" && c.courseId) return loads.filter((l) => l.courseId === c.courseId);
  if (c.scope === "TYPE_SEANCE" && c.sessionKind) {
    const kind = c.sessionKind as "CM" | "TD" | "TP" | "PTUT";
    return loads.map((l) => ({ ...l, sessions: Math.ceil(l.byKind?.[kind] ?? 0) })).filter((l) => l.sessions > 0);
  }
  return loads;
}

/** Estimation d'impact d'une contrainte (en direct, avec les seuils courants). */
export function impactFor(env: ImpactEnv, c: ConstraintRow): ImpactResult {
  const periodId = c.periodId && env.periods.has(c.periodId) ? c.periodId : env.defaultPeriodId;
  const period = periodId ? env.periods.get(periodId) : undefined;
  const periodWeeks = period?.weeks ?? 18;
  let weeks = periodWeeks;
  if (period && c.recurrence !== "PONCTUELLE" && (c.startsOn || c.endsOn)) {
    const start = c.startsOn && c.startsOn > period.startsOn ? c.startsOn : period.startsOn;
    const end = c.endsOn && c.endsOn < period.endsOn ? c.endsOn : period.endsOn;
    weeks = Math.min(periodWeeks, countTeachingWeeks(start, end));
  }
  // Une contrainte limitée à une matière ou à un type de séance ne retire pas de créneaux aux autres enseignements.
  const others = (env.accepted.get(c.teacherId) ?? []).filter(
    (o) => o.id !== c.id && o.scope === "TOUTES_MATIERES" && (o.periodId === periodId || o.periodId == null) && o.constraint.recurrence !== "PONCTUELLE",
  );
  const otherCells = new Set<string>();
  for (const o of others) for (const k of blockedCells(o.constraint, env.settings.grid).cells) otherCells.add(k);
  return estimateImpact({
    constraint: toImpactConstraint(c), grid: env.settings.grid, weeks, periodWeeks,
    courses: loadsInScope(env.loads.get(`${c.teacherId}:${periodId}`) ?? [], c), otherCells: [...otherCells], thresholds: thresholdsOf(env.settings.circuit),
  });
}

export interface ConstraintView {
  id: string;
  teacherId: string;
  teacherName: string;
  departmentId: string;
  periodId: string | null;
  periodCode: string | null;
  kind: string;
  kindLabel: string;
  recurrence: string;
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
  value: number | null;
  startsOn: string | null;
  endsOn: string | null;
  reason: string;
  hardness: "DURE" | "PREFERENCE";
  weight: number;
  /** Portée : toutes les matières, une matière, un type de séance, un groupe. */
  scope: string;
  scopeLabel: string;
  courseId: string | null;
  sessionKind: string | null;
  groupId: string | null;
  status: CStatus;
  statusLabel: string;
  tone: ReturnType<typeof statusTone>;
  contestationCount: number;
  /** Déposée après le verrouillage du jeu de contraintes (ConstraintWindow.lockedAt). */
  afterLock: boolean;
  hasAttachment: boolean;
  submittedAt: string | null;
  transmittedAt: string | null;
  transmittedByName: string | null;
  /** Avis du responsable de l'emploi du temps joint à la transmission. */
  transmissionNote: string | null;
  /** Plage retenue (décision partielle) ; la demande initiale reste dans weekdays, startMinute, endMinute. */
  retained: Plage | null;
  rangeLabel: string;
  retainedLabel: string | null;
  /** Date limite d'instruction (TeacherConstraint.expiresAt, sinon calculée à partir du délai du circuit). */
  deadline: string | null;
  impact: ImpactResult;
  waitingDays: number;
  lateDays: number;
  actions: CAction[];
  lastDecision: { outcome: string; outcomeLabel: string; reason: string; decidedAt: string; author: string | null } | null;
}

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function rangeLabelOf(c: { kind: string; value: number | null; weekdays: number[]; startMinute: number | null; endMinute: number | null }): string {
  return c.kind === "MAX_HEURES_JOUR" ? `Au plus ${c.value ?? "?"} h par jour` : c.kind === "MAX_JOURS_SEMAINE" ? `Au plus ${c.value ?? "?"} jours par semaine` : c.kind === "REGROUPEMENT_JOURS" ? `Sur ${c.value ?? "?"} jours` : describeRange(c.weekdays, c.startMinute, c.endMinute);
}

export async function loadConstraintViews(
  tx: TenantTx, ctx: ServerContext, where: Prisma.TeacherConstraintWhereInput | ((scope: Scope) => Prisma.TeacherConstraintWhereInput),
): Promise<{ scope: Scope; settings: ModuleSettings; env: ImpactEnv; views: ConstraintView[]; now: Date }> {
  const scope = await loadScope(tx, ctx);
  const settings = await loadSettings(tx, ctx, scope);
  const rows = await tx.teacherConstraint.findMany({
    where: { organizationId: ctx.organizationId, ...(typeof where === "function" ? where(scope) : where) },
    include: {
      teacher: { select: { firstName: true, lastName: true } },
      decisions: { where: { outcome: { not: "TRANSMISE" } }, orderBy: { decidedAt: "desc" }, take: 1, include: { author: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
  });
  const env = await loadImpactEnv(tx, ctx, scope, settings, [...new Set(rows.map((r) => r.teacherId))]);
  // Libellés de portée : matières et groupes cités par les demandes.
  const courseIds = [...new Set(rows.map((r) => r.courseId).filter((x): x is string => !!x))];
  const groupIds = [...new Set(rows.map((r) => r.groupId).filter((x): x is string => !!x))];
  const transmitterIds = [...new Set(rows.map((r) => r.transmittedById).filter((x): x is string => !!x))];
  const [courses, groups, transmitters] = await Promise.all([
    courseIds.length ? tx.course.findMany({ where: { organizationId: ctx.organizationId, id: { in: courseIds } }, select: { id: true, code: true, title: true } }) : [],
    groupIds.length ? tx.group.findMany({ where: { organizationId: ctx.organizationId, id: { in: groupIds } }, select: { id: true, name: true } }) : [],
    transmitterIds.length ? tx.user.findMany({ where: { organizationId: ctx.organizationId, id: { in: transmitterIds } }, select: { id: true, firstName: true, lastName: true } }) : [],
  ]);
  const courseName = new Map(courses.map((c) => [c.id, `${c.code} – ${c.title}`]));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const transmitterName = new Map(transmitters.map((u) => [u.id, personName(u)]));

  const now = new Date();
  const twoLevels = settings.circuit.circuit === "RESPONSABLE_PUIS_CHEF";
  const views = rows.map((r): ConstraintView => {
    const impact = impactFor(env, r);
    const status: CStatus = r.status;
    const pending = status === "SOUMISE" || status === "TRANSMISE";
    const since = status === "TRANSMISE" ? r.transmittedAt : status === "SOUMISE" ? r.submittedAt : null;
    const deadline = pending ? deadlineOf(r, { responsableJours: settings.circuit.delaiResponsableJours, chefJours: settings.circuit.delaiChefJours }) : null;
    const lateDays = pending ? latenessDays(deadline, now) : 0;
    const lastDecision = r.decisions[0];
    const retained: Plage | null = status === "PARTIELLE" ? effectivePlage(r) : null;
    const scopeDetail =
      r.scope === "MATIERE" ? (r.courseId ? courseName.get(r.courseId) : null)
      : r.scope === "TYPE_SEANCE" ? (r.sessionKind ? SESSION_KIND_LABEL[r.sessionKind] ?? r.sessionKind : null)
      : r.scope === "GROUPE" ? (r.groupId ? groupName.get(r.groupId) : null)
      : null;
    return {
      id: r.id, teacherId: r.teacherId, teacherName: personName(r.teacher), departmentId: r.departmentId,
      periodId: r.periodId, periodCode: r.periodId ? (env.periods.get(r.periodId)?.code ?? null) : null,
      kind: r.kind, kindLabel: CONSTRAINT_KIND_LABEL[r.kind] ?? r.kind, recurrence: r.recurrence, weekdays: r.weekdays,
      startMinute: r.startMinute, endMinute: r.endMinute, value: r.value, startsOn: iso(r.startsOn), endsOn: iso(r.endsOn),
      reason: r.reason, hardness: r.hardness, weight: r.weight,
      scope: r.scope, scopeLabel: scopeDetail ? `${CONSTRAINT_SCOPE_LABEL[r.scope]} : ${scopeDetail}` : (CONSTRAINT_SCOPE_LABEL[r.scope] ?? r.scope), courseId: r.courseId, sessionKind: r.sessionKind, groupId: r.groupId,
      status, statusLabel: statusLabel(status, { contestationCount: r.contestationCount, hardness: r.hardness }), tone: statusTone(status),
      contestationCount: r.contestationCount, afterLock: r.afterLock, hasAttachment: !!r.attachmentKey,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      transmittedAt: r.transmittedAt?.toISOString() ?? null,
      transmittedByName: r.transmittedById ? (transmitterName.get(r.transmittedById) ?? null) : null,
      transmissionNote: r.transmissionNote,
      retained,
      rangeLabel: rangeLabelOf(r),
      retainedLabel: retained ? describeRange(retained.weekdays, retained.startMinute, retained.endMinute) : null,
      deadline: deadline?.toISOString() ?? null,
      impact,
      waitingDays: since ? Math.max(0, Math.floor((now.getTime() - since.getTime()) / 86_400_000)) : 0,
      lateDays,
      actions: availableActions({
        status, contestationCount: r.contestationCount, transmitted: !!r.transmittedAt, overThreshold: impact.overThreshold, twoLevels,
        overdue: !!deadline && deadline < now, actorRole: ctx.dbRole, actorId: ctx.userId, teacherId: r.teacherId,
      }),
      lastDecision: lastDecision
        ? { outcome: lastDecision.outcome, outcomeLabel: DECISION_OUTCOME_LABEL[lastDecision.outcome] ?? lastDecision.outcome, reason: lastDecision.reason, decidedAt: lastDecision.decidedAt.toISOString(), author: lastDecision.author ? personName(lastDecision.author) : null }
        : null,
    };
  });
  return { scope, settings, env, views, now };
}

export interface TimelineEvent {
  at: string;
  actor: string | null;
  label: string;
  detail: string | null;
}

const AUDIT_LABEL: Record<string, string> = {
  "constraint.create": "Saisie en brouillon",
  "constraint.update": "Modification du brouillon",
  "constraint.submit": "Soumission",
  "constraint.withdraw": "Retrait de la demande",
  "constraint.contest": "Contestation de la décision",
};

/** Actions d'audit dont la ligne de ConstraintDecision (avec son motif) tient lieu d'événement. */
const DECISION_AUDITS = new Set(["constraint.decide", "constraint.transmit", "constraint.expire"]);

/** Chronologie : actions du journal d'audit et décisions, avec auteur, date-heure et motif (CON-CA-12). */
export async function loadTimeline(tx: TenantTx, ctx: ServerContext, constraintId: string): Promise<TimelineEvent[]> {
  const [audit, decisions] = await Promise.all([
    tx.auditLog.findMany({ where: { organizationId: ctx.organizationId, entityType: "TeacherConstraint", entityId: constraintId }, include: { actor: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: "asc" } }),
    tx.constraintDecision.findMany({ where: { organizationId: ctx.organizationId, constraintId }, include: { author: { select: { firstName: true, lastName: true } } }, orderBy: { decidedAt: "asc" } }),
  ]);
  const events: TimelineEvent[] = [];
  for (const a of audit) {
    if (DECISION_AUDITS.has(a.action)) continue;
    const d = a.details as Record<string, unknown> | null;
    events.push({ at: a.createdAt.toISOString(), actor: a.actor ? personName(a.actor) : null, label: AUDIT_LABEL[a.action] ?? a.action, detail: typeof d?.reason === "string" ? d.reason : null });
  }
  for (const d of decisions) events.push({ at: d.decidedAt.toISOString(), actor: d.author ? personName(d.author) : null, label: DECISION_OUTCOME_LABEL[d.outcome] ?? d.outcome, detail: d.reason });
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
