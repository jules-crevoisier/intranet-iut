import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import {
  availableActions, latenessDays, parseWorkflow, statusLabel, statusTone, type CAction, type CStatus, type Workflow,
} from "../lib/constraint-workflow";
import {
  blockedCells, countTeachingWeeks, estimateImpact, type CourseLoad, type ImpactConstraint, type ImpactResult, type Thresholds,
} from "../lib/impact";
import { CONSTRAINT_KIND_LABEL, describeRange, personName } from "../lib/labels";
import type { CircuitSettings } from "../lib/settings";
import { loadScope, loadSettings, type ModuleSettings, type Scope } from "./scope";

export interface PeriodInfo {
  id: string;
  code: string;
  startsOn: Date;
  endsOn: Date;
  weeks: number;
}

export interface ImpactEnv {
  settings: ModuleSettings;
  periods: Map<string, PeriodInfo>;
  defaultPeriodId: string | null;
  loads: Map<string, CourseLoad[]>;
  accepted: Map<string, { id: string; periodId: string | null; constraint: ImpactConstraint }[]>;
}

export function thresholdsOf(c: CircuitSettings): Thresholds {
  return { twoLevels: c.circuit === "RESPONSABLE_PUIS_CHEF", seuilHeures: c.seuilHeures, seuilPourcent: c.seuilPourcent, seuilJoursEntiers: c.seuilJoursEntiers };
}

type ConstraintRow = {
  id: string; teacherId: string; periodId: string | null; kind: string; recurrence: string; weekdays: number[];
  startMinute: number | null; endMinute: number | null; value: number | null; startsOn: Date | null; endsOn: Date | null;
};

export const toImpactConstraint = (c: ConstraintRow): ImpactConstraint => ({
  kind: c.kind, recurrence: c.recurrence, weekdays: c.weekdays, startMinute: c.startMinute, endMinute: c.endMinute, value: c.value, startsOn: c.startsOn, endsOn: c.endsOn,
});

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
    const hours = s.hoursCm + s.hoursTd + s.hoursTp + s.hoursPtut;
    const sessions = Math.ceil(hours / (s.course.sessionMinutes / 60));
    const key = `${s.teacherId}:${s.course.periodId}`;
    loads.set(key, [...(loads.get(key) ?? []), { courseId: s.course.id, code: s.course.code, title: s.course.title, sessions }]);
  }
  const acceptedRows = teacherIds.length
    ? await tx.teacherConstraint.findMany({ where: { organizationId: ctx.organizationId, teacherId: { in: teacherIds }, status: { in: ["ACCEPTEE_DURE", "ACCEPTEE_PREFERENCE"] } } })
    : [];
  const accepted = new Map<string, { id: string; periodId: string | null; constraint: ImpactConstraint }[]>();
  for (const r of acceptedRows) accepted.set(r.teacherId, [...(accepted.get(r.teacherId) ?? []), { id: r.id, periodId: r.periodId, constraint: toImpactConstraint(r) }]);
  return { settings, periods, defaultPeriodId, loads, accepted };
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
  const others = (env.accepted.get(c.teacherId) ?? []).filter((o) => o.id !== c.id && (o.periodId === periodId || o.periodId == null) && o.constraint.recurrence !== "PONCTUELLE");
  const otherCells = new Set<string>();
  for (const o of others) for (const k of blockedCells(o.constraint, env.settings.grid).cells) otherCells.add(k);
  return estimateImpact({
    constraint: toImpactConstraint(c), grid: env.settings.grid, weeks, periodWeeks,
    courses: env.loads.get(`${c.teacherId}:${periodId}`) ?? [], otherCells: [...otherCells], thresholds: thresholdsOf(env.settings.circuit),
  });
}

export interface ConstraintView {
  id: string;
  teacherId: string;
  teacherName: string;
  departmentId: string;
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
  status: CStatus;
  statusLabel: string;
  tone: ReturnType<typeof statusTone>;
  workflow: Workflow;
  submittedAt: string | null;
  rangeLabel: string;
  impact: ImpactResult;
  waitingDays: number;
  lateDays: number;
  actions: CAction[];
  lastDecision: { outcome: string; reason: string; decidedAt: string; author: string | null } | null;
}

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export async function loadConstraintViews(
  tx: TenantTx, ctx: ServerContext, where: Record<string, unknown> | ((scope: Scope) => Record<string, unknown>),
): Promise<{ scope: Scope; settings: ModuleSettings; env: ImpactEnv; views: ConstraintView[]; now: Date }> {
  const scope = await loadScope(tx, ctx);
  const settings = await loadSettings(tx, ctx, scope);
  const rows = await tx.teacherConstraint.findMany({
    where: { organizationId: ctx.organizationId, ...(typeof where === "function" ? where(scope) : where) },
    include: {
      teacher: { select: { firstName: true, lastName: true } },
      decisions: { orderBy: { decidedAt: "desc" }, take: 1, include: { author: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
  });
  const env = await loadImpactEnv(tx, ctx, scope, settings, [...new Set(rows.map((r) => r.teacherId))]);
  const now = new Date();
  const twoLevels = settings.circuit.circuit === "RESPONSABLE_PUIS_CHEF";
  const views = rows.map((r): ConstraintView => {
    const workflow = parseWorkflow(r.estimatedImpact);
    const impact = impactFor(env, r);
    const status = r.status as CStatus;
    const since = status === "SOUMISE" ? (workflow.stage === "CHEF" && workflow.transmittedAt ? new Date(workflow.transmittedAt) : r.submittedAt) : null;
    const delai = workflow.stage === "CHEF" ? settings.circuit.delaiChefJours : settings.circuit.delaiResponsableJours;
    const lastDecision = r.decisions[0];
    return {
      id: r.id, teacherId: r.teacherId, teacherName: personName(r.teacher), departmentId: r.departmentId,
      periodCode: r.periodId ? (env.periods.get(r.periodId)?.code ?? null) : null,
      kind: r.kind, kindLabel: CONSTRAINT_KIND_LABEL[r.kind] ?? r.kind, recurrence: r.recurrence, weekdays: r.weekdays,
      startMinute: r.startMinute, endMinute: r.endMinute, value: r.value, startsOn: iso(r.startsOn), endsOn: iso(r.endsOn),
      reason: r.reason, hardness: r.hardness, weight: r.weight, status, statusLabel: statusLabel(status, workflow), tone: statusTone(status), workflow,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      rangeLabel: r.kind === "MAX_HEURES_JOUR" ? `Au plus ${r.value ?? "?"} h par jour` : r.kind === "MAX_JOURS_SEMAINE" ? `Au plus ${r.value ?? "?"} jours par semaine` : r.kind === "REGROUPEMENT_JOURS" ? `Sur ${r.value ?? "?"} jours` : describeRange(r.weekdays, r.startMinute, r.endMinute),
      impact,
      waitingDays: since ? Math.max(0, Math.floor((now.getTime() - since.getTime()) / 86_400_000)) : 0,
      lateDays: since ? latenessDays(since, now, delai) : 0,
      actions: availableActions({ status, workflow, overThreshold: impact.overThreshold, twoLevels, actorRole: ctx.dbRole, actorId: ctx.userId, teacherId: r.teacherId }),
      lastDecision: lastDecision ? { outcome: lastDecision.outcome, reason: lastDecision.reason, decidedAt: lastDecision.decidedAt.toISOString(), author: lastDecision.author ? personName(lastDecision.author) : null } : null,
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
  "constraint.transmit": "Transmission au chef de département",
  "constraint.contest": "Contestation de la décision",
  "constraint.decide": "Décision",
};

const OUTCOME_LABEL: Record<string, string> = {
  ACCEPTEE_DURE: "Acceptée comme contrainte dure",
  ACCEPTEE_PREFERENCE: "Acceptée comme préférence pondérée",
  REFUSEE: "Refusée",
  EXPIREE: "Expirée",
};

/** Chronologie : actions du journal d'audit et décisions, avec auteur, date-heure et motif (CON-CA-12). */
export async function loadTimeline(tx: TenantTx, ctx: ServerContext, constraintId: string): Promise<TimelineEvent[]> {
  const [audit, decisions] = await Promise.all([
    tx.auditLog.findMany({ where: { organizationId: ctx.organizationId, entityType: "TeacherConstraint", entityId: constraintId }, include: { actor: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: "asc" } }),
    tx.constraintDecision.findMany({ where: { organizationId: ctx.organizationId, constraintId }, include: { author: { select: { firstName: true, lastName: true } } }, orderBy: { decidedAt: "asc" } }),
  ]);
  const events: TimelineEvent[] = [];
  const decisionAudits = audit.filter((a) => a.action === "constraint.decide");
  for (const a of audit) {
    // La décision est décrite par ConstraintDecision (qui porte le motif) ; on n'affiche pas la ligne d'audit en double.
    if (a.action === "constraint.decide" && decisions.length >= decisionAudits.length) continue;
    const d = a.details as Record<string, unknown> | null;
    events.push({
      at: a.createdAt.toISOString(), actor: a.actor ? personName(a.actor) : null, label: AUDIT_LABEL[a.action] ?? a.action,
      detail: typeof d?.reason === "string" ? d.reason : typeof d?.outcome === "string" ? (OUTCOME_LABEL[d.outcome] ?? null) : null,
    });
  }
  for (const d of decisions) events.push({ at: d.decidedAt.toISOString(), actor: d.author ? personName(d.author) : null, label: OUTCOME_LABEL[d.outcome] ?? d.outcome, detail: d.reason });
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
