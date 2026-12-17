import "server-only";
import type { TenantTx } from "@nexus/db";
import { addDays, formatDayLong, formatRange, formatTime, parisParts, parisToInstant } from "@/features/emploi-du-temps/dates";
import { getOwnGroupIds } from "@/features/emploi-du-temps/queries";
import { kindShort } from "@/features/emploi-du-temps/labels";
import { chargerReservations } from "@/features/salles/data";
import { CONSTRAINT_KIND_LABEL } from "@/features/previsionnel/lib/labels";
import { loanState, type LoanState } from "@/features/materiel/states";
import { lireRegles } from "@/features/scolarite/data";
import * as droits from "@/features/scolarite/permissions";
import { absencesEtudiant, fileJustificatifs, listeEvaluations } from "@/features/scolarite/queries";
import { inTenant, type ServerContext } from "./context";

/**
 * Données du tableau de bord « Ma journée ». Chaque fonction est indépendante : un bloc en échec
 * n'empêche pas les autres de s'afficher. Toutes les requêtes passent par `inTenant`.
 */

const personFullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

/** Nombre maximal de lignes détaillées par bloc ; le total est toujours donné en plus. */
const MAX_ROWS = 5;

export interface DayInfo {
  /** « jeudi 15 janvier 2026 », à Paris. */
  label: string;
  start: Date;
  end: Date;
  ymd: string;
}

export function today(now = new Date()): DayInfo {
  const ymd = parisParts(now).ymd;
  return { ymd, label: formatDayLong(ymd, true), start: parisToInstant(ymd, 0), end: parisToInstant(addDays(ymd, 1), 0) };
}

export async function loadFirstName(ctx: ServerContext): Promise<string | null> {
  return inTenant(ctx, async (tx) => {
    const u = await tx.user.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.userId }, select: { firstName: true } });
    return u?.firstName ?? null;
  });
}

/** Filtre de département : seulement quand le nœud de rattachement est un département. */
async function departmentFilter(tx: TenantTx, ctx: ServerContext): Promise<{ departmentId?: string }> {
  const scope = await tx.organization.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.scopeId }, select: { kind: true } });
  return scope?.kind === "DEPARTEMENT" ? { departmentId: ctx.scopeId } : {};
}

// ---------------------------------------------------------------- Séances

export interface SessionLine {
  id: string;
  title: string;
  /** « jeudi 15 janvier, 9 h 45 à 11 h 15 » ; « aujourd’hui, 9 h 45 à 11 h 15 » le jour même : toujours datée. */
  when: string;
  meta: string;
  /** Champs détaillés pour la mise en forme riche. */
  kind: string;
  kindLabel: string;
  day: string;
  isToday: boolean;
  range: string;
  room: string | null;
  groups: string;
  startsAt: string;
  endsAt: string;
  note: { tone: "info" | "warning" | "danger" | "neutral"; label: string } | null;
}

export interface SessionsBlock {
  rows: SessionLine[];
  total: number;
  /** Prochaine séance à venir (pour l'état vide), au format absolu. */
  next: string | null;
}

/** `personal` : séances de l'utilisateur (étudiant : ses groupes, enseignant : ses séances), à venir. Sinon séances du jour du périmètre. */
export async function loadSessions(ctx: ServerContext, mode: "student" | "teacher" | "scope"): Promise<SessionsBlock> {
  const now = new Date();
  const day = today(now);
  const groupIds = mode === "student" ? await getOwnGroupIds(ctx) : [];
  return inTenant(ctx, async (tx) => {
    const base = { organizationId: ctx.organizationId, status: { not: "BROUILLON" as const } };
    const personal = mode === "student" ? { groups: { some: { groupId: { in: groupIds } } } } : mode === "teacher" ? { teachers: { some: { teacherId: ctx.userId } } } : {};
    const scope = mode === "scope" ? await departmentFilter(tx, ctx) : {};
    const window = mode === "scope" ? { startsAt: { gte: day.start, lt: day.end } } : { endsAt: { gte: now } };
    const where = { ...base, ...personal, ...scope, ...window };
    const [rows, total] = await Promise.all([
      tx.session.findMany({
        where,
        orderBy: { startsAt: "asc" },
        take: MAX_ROWS,
        include: {
          course: { select: { title: true } },
          room: { select: { name: true } },
          groups: { include: { group: { select: { name: true } } } },
          changes: { where: { createdAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } }, orderBy: { createdAt: "desc" }, take: 1, select: { kind: true } },
        },
      }),
      tx.session.count({ where }),
    ]);
    const lines: SessionLine[] = rows.map((s) => {
      const a = parisParts(s.startsAt);
      const b = parisParts(s.endsAt);
      const range = formatRange(a.minute, b.minute);
      const groups = s.groups.map((g) => g.group.name).join(", ");
      const change = s.changes[0]?.kind;
      return {
        id: s.id,
        title: s.course.title,
        when: `${a.ymd === day.ymd ? "aujourd’hui" : formatDayLong(a.ymd)}, ${range}`,
        meta: [kindShort[s.kind] ?? s.kind, groups ? `groupe ${groups}` : null, s.room?.name ?? "salle à préciser"].filter(Boolean).join(" · "),
        kind: s.kind,
        kindLabel: kindShort[s.kind] ?? s.kind,
        day: a.ymd === day.ymd ? "Aujourd’hui" : formatDayLong(a.ymd),
        isToday: a.ymd === day.ymd,
        range,
        room: s.room?.name ?? null,
        groups,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        note:
          s.status === "ANNULEE"
            ? { tone: "danger", label: "Annulée" }
            : change === "CHANGEMENT_SALLE"
              ? { tone: "warning", label: "Salle modifiée" }
              : change === "DEPLACEMENT"
                ? { tone: "warning", label: "Déplacée" }
                : change === "CHANGEMENT_ENSEIGNANT"
                  ? { tone: "warning", label: "Enseignant modifié" }
                  : null,
      };
    });
    let next: string | null = null;
    if (lines.length === 0 && mode === "scope") {
      const n = await tx.session.findFirst({ where: { ...base, ...scope, startsAt: { gte: day.end } }, orderBy: { startsAt: "asc" }, select: { startsAt: true } });
      if (n) next = formatDayLong(parisParts(n.startsAt).ymd, true);
    }
    return { rows: lines, total, next };
  });
}

// ---------------------------------------------------------------- Matériel

export interface LoanLine {
  id: string;
  title: string;
  who: string | null;
  due: string;
  state: LoanState;
}

export interface LoansBlock {
  rows: LoanLine[];
  total: number;
}

const loanInclude = {
  items: { select: { item: { select: { label: true, category: { select: { name: true } } } } } },
  borrower: { select: { firstName: true, lastName: true } },
} as const;

function loanTitle(l: { projectReason: string; items: { item: { label: string; category: { name: string } } }[] }): string {
  if (l.items.length === 0) return l.projectReason;
  const first = l.items[0]!.item.label;
  return l.items.length === 1 ? first : `${first} et ${l.items.length - 1} autre${l.items.length > 2 ? "s" : ""}`;
}

function dueLabel(d: Date): string {
  const p = parisParts(d);
  return `${formatDayLong(p.ymd)}, avant ${formatTime(p.minute)}`;
}

function pickupLabel(d: Date): string {
  const p = parisParts(d);
  return `À remettre le ${formatDayLong(p.ymd)}, à ${formatTime(p.minute)}`;
}

/** Emprunts de l'utilisateur : demandés, validés, remis ou en retard. */
export async function loadMyLoans(ctx: ServerContext): Promise<LoansBlock> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = { organizationId: ctx.organizationId, borrowerId: ctx.userId, status: { in: ["DEMANDE", "VALIDE", "SORTI", "EN_RETARD"] as ("DEMANDE" | "VALIDE" | "SORTI" | "EN_RETARD")[] } };
    const [rows, total] = await Promise.all([
      tx.loan.findMany({ where, include: loanInclude, orderBy: { plannedEnd: "asc" }, take: MAX_ROWS }),
      tx.loan.count({ where }),
    ]);
    return {
      total,
      rows: rows.map((l) => ({
        id: l.id,
        title: loanTitle(l),
        who: null,
        due: dueLabel(l.plannedEnd),
        state: loanState(l.status === "SORTI" && l.plannedEnd < now ? "EN_RETARD" : l.status),
      })),
    };
  });
}

/** Pour le gestionnaire : demandes à valider, remises et retours du jour, retards. */
export async function loadLoanQueue(ctx: ServerContext): Promise<LoansBlock & { toValidate: number; late: number }> {
  const now = new Date();
  const day = today(now);
  return inTenant(ctx, async (tx) => {
    const where = {
      organizationId: ctx.organizationId,
      OR: [
        { status: "DEMANDE" as const },
        // Emprunts validés à remettre aujourd'hui, et retours attendus aujourd'hui ou en retard.
        { status: "VALIDE" as const, plannedStart: { gte: day.start, lt: day.end } },
        { status: { in: ["SORTI", "EN_RETARD"] as ("SORTI" | "EN_RETARD")[] }, plannedEnd: { lt: day.end } },
      ],
    };
    const [rows, total, toValidate, late] = await Promise.all([
      tx.loan.findMany({ where, include: loanInclude, orderBy: { plannedEnd: "asc" }, take: MAX_ROWS }),
      tx.loan.count({ where }),
      tx.loan.count({ where: { organizationId: ctx.organizationId, status: "DEMANDE" } }),
      tx.loan.count({ where: { organizationId: ctx.organizationId, status: { in: ["SORTI", "EN_RETARD"] }, plannedEnd: { lt: now } } }),
    ]);
    return {
      total,
      toValidate,
      late,
      rows: rows.map((l) => ({
        id: l.id,
        title: loanTitle(l),
        who: personFullName(l.borrower),
        due: l.status === "VALIDE" ? pickupLabel(l.plannedStart) : dueLabel(l.plannedEnd),
        state: loanState(l.status === "SORTI" && l.plannedEnd < now ? "EN_RETARD" : l.status),
      })),
    };
  });
}

// ---------------------------------------------------------------- Contraintes

export interface ConstraintLine {
  id: string;
  teacher: string;
  kind: string;
  since: string;
}

export interface ConstraintsBlock {
  rows: ConstraintLine[];
  total: number;
  /** Date de dépôt de la plus ancienne, en toutes lettres. */
  oldest: string | null;
}

export async function loadConstraintsToReview(ctx: ServerContext): Promise<ConstraintsBlock> {
  return inTenant(ctx, async (tx) => {
    const where = { organizationId: ctx.organizationId, status: "SOUMISE" as const, ...(await departmentFilter(tx, ctx)) };
    const [rows, total] = await Promise.all([
      tx.teacherConstraint.findMany({
        where,
        orderBy: { submittedAt: "asc" },
        take: MAX_ROWS,
        select: { id: true, kind: true, submittedAt: true, createdAt: true, teacher: { select: { firstName: true, lastName: true } } },
      }),
      tx.teacherConstraint.count({ where }),
    ]);
    const since = (r: (typeof rows)[number]) => formatDayLong(parisParts(r.submittedAt ?? r.createdAt).ymd, true);
    return {
      total,
      oldest: rows[0] ? since(rows[0]) : null,
      rows: rows.map((r) => ({ id: r.id, teacher: personFullName(r.teacher), kind: CONSTRAINT_KIND_LABEL[r.kind] ?? "Contrainte", since: `déposée le ${since(r)}` })),
    };
  });
}

// ---------------------------------------------------------------- Scolarité

export interface PendingLine {
  id: string;
  title: string;
  detail: string;
  href: string;
}

export interface PendingBlock {
  rows: PendingLine[];
  total: number;
}

export async function loadJustificationsToProcess(ctx: ServerContext): Promise<PendingBlock> {
  return inTenant(ctx, async (tx) => {
    const open = (await fileJustificatifs(tx, ctx)).filter((d) => d.etat !== "DECIDE");
    return {
      total: open.length,
      rows: open.slice(0, MAX_ROWS).map((d) => ({
        id: d.id,
        title: d.etudiant,
        detail: `Déposé le ${d.depot}${d.tardif ? ", après le délai" : ""}`,
        href: "/scolarite/justificatifs",
      })),
    };
  });
}

/** Évaluations dont les notes restent à saisir (ou à publier pour les rôles qui publient). */
export async function loadGradesToEnter(ctx: ServerContext): Promise<PendingBlock & { toPublish: number }> {
  return inTenant(ctx, async (tx) => {
    const evals = await listeEvaluations(tx, ctx, !droits.peutGererToutesMatieres(ctx.dbRole));
    const toEnter = evals.filter((e) => e.etat === "PASSEE" || e.etat === "EN_CORRECTION");
    const toPublish = droits.peutPublierNotes(ctx.dbRole) ? evals.filter((e) => e.etat === "NOTEE") : [];
    const all = [...toEnter, ...toPublish];
    return {
      total: all.length,
      toPublish: toPublish.length,
      rows: all.slice(0, MAX_ROWS).map((e) => ({
        id: e.id,
        title: e.titre,
        detail: `${e.matiere}${e.date ? `, le ${e.date}` : ""} · ${e.etat === "NOTEE" ? "notes saisies, à publier" : `${e.notes} note${e.notes > 1 ? "s" : ""} sur ${e.effectif}`}`,
        href: `/scolarite/notes/${e.id}`,
      })),
    };
  });
}

/** Absences de l'étudiant qu'il peut encore justifier. */
export async function loadAbsencesToJustify(ctx: ServerContext): Promise<PendingBlock> {
  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const a = await absencesEtudiant(tx, ctx, ctx.userId, regles);
    const open = a.lignes.filter((l) => l.deposable);
    return {
      total: open.length,
      rows: open.slice(0, MAX_ROWS).map((l) => ({ id: l.id, title: l.matiere, detail: `Absence du ${l.date}, ${l.horaire}`, href: "/scolarite/absences/deposer" })),
    };
  });
}

// ---------------------------------------------------------------- Salles

export async function loadBookingsToValidate(ctx: ServerContext): Promise<PendingBlock> {
  const rows = await chargerReservations(ctx, "a-valider");
  return {
    total: rows.length,
    rows: rows.slice(0, MAX_ROWS).map((r) => {
      const p = parisParts(r.debut);
      const e = parisParts(r.fin);
      return { id: r.id, title: `${r.salle}, ${formatDayLong(p.ymd)}`, detail: `${formatRange(p.minute, e.minute)} · ${r.demandeur} · ${r.objet}`, href: "/salles/reservations" };
    }),
  };
}
