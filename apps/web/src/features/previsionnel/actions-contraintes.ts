"use server";

import { revalidatePath } from "next/cache";
import type { ConstraintHardness, ConstraintKind, ConstraintRecurrence, ConstraintScope, Prisma, SessionKind } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { fail, num, str, type ActionResult } from "./action-types";
import {
  addBusinessDays, applyTransition, isGenericReason, validateConstraintDraft,
  type CAction, type Plage,
} from "./lib/constraint-workflow";
import type { ImpactResult } from "./lib/impact";
import { DECISION_OUTCOME_LABEL } from "./lib/labels";
import { can } from "./lib/permissions";
import { canSubmitIn, fmtDay, todayIso } from "./lib/windows";
import { impactFor, loadConstraintViews, loadImpactEnv, type ConstraintView } from "./server/constraints";
import { notify, usersWithRole, writeAudit } from "./server/helpers";
import { loadScope, loadSettings } from "./server/scope";
import { findWindow } from "./server/windows";

const done = () => revalidatePath("/previsionnel", "layout");

const KINDS: ConstraintKind[] = ["INDISPONIBILITE", "PLAGE_SOUHAITEE", "MAX_HEURES_JOUR", "MAX_JOURS_SEMAINE", "PAS_DE_COURS_TARDIF", "REGROUPEMENT_JOURS", "AUTRE"];
const RECURRENCES: ConstraintRecurrence[] = ["PONCTUELLE", "HEBDOMADAIRE", "TOUTES_LES_SEMAINES_PAIRES", "TOUTES_LES_SEMAINES_IMPAIRES", "PERIODE"];
const SCOPES: ConstraintScope[] = ["TOUTES_MATIERES", "MATIERE", "TYPE_SEANCE", "GROUPE"];
const SESSION_KINDS: SessionKind[] = ["CM", "TD", "TP", "PTUT"];

export interface ConstraintDraft {
  id?: string;
  periodId: string | null;
  kind: string;
  recurrence: string;
  hardness: string;
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
  value: number | string | null;
  startsOn: string | null;
  endsOn: string | null;
  reason: string;
  /** Portée de la contrainte : toutes les matières (défaut), une matière, un type de séance ou un groupe. */
  scope?: string;
  courseId?: string | null;
  sessionKind?: string | null;
  groupId?: string | null;
}

/** Aperçu d'impact pour une contrainte en cours de saisie (réponse sous 2 secondes, CON-CA-05). */
export interface ImpactPreview {
  impact: ImpactResult;
  genericReason: boolean;
}

const asDate = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00.000Z`) : null);

function normalise(d: ConstraintDraft) {
  return {
    kind: d.kind,
    recurrence: d.recurrence,
    weekdays: [...new Set((d.weekdays ?? []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5))].sort(),
    startMinute: num(d.startMinute),
    endMinute: num(d.endMinute),
    value: num(d.value),
    startsOn: d.startsOn || null,
    endsOn: d.endsOn || null,
    reason: str(d.reason),
    scope: SCOPES.includes(d.scope as ConstraintScope) ? (d.scope as ConstraintScope) : ("TOUTES_MATIERES" as ConstraintScope),
    courseId: d.courseId || null,
    sessionKind: d.sessionKind || null,
    groupId: d.groupId || null,
  };
}

function toRow(teacherId: string, periodId: string | null, n: ReturnType<typeof normalise>, id = "draft") {
  return {
    id, teacherId, periodId, kind: n.kind, recurrence: n.recurrence, weekdays: n.weekdays, startMinute: n.startMinute, endMinute: n.endMinute, value: n.value,
    startsOn: asDate(n.startsOn), endsOn: asDate(n.endsOn), scope: n.scope, courseId: n.courseId, sessionKind: n.sessionKind,
  };
}

/** Impact estimé (TeacherConstraint.estimatedImpact) : le circuit, lui, vit dans les colonnes du modèle. */
function impactJson(impact: ImpactResult): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify({
      slotsLost: impact.slotsLostPerWeek,
      sessionsAffected: impact.sessionsAffected,
      score: Math.round(impact.percent * 10) / 1000,
      hoursLost: impact.hoursLostTotal,
      percent: impact.percent,
      fullDays: impact.fullDays,
      risk: impact.risk,
      overThreshold: impact.overThreshold,
      computedAt: new Date().toISOString(),
    }),
  ) as Prisma.InputJsonValue;
}

function isTeacherRole(ctx: ServerContext) {
  return can.isTeacher(ctx.dbRole);
}

export async function previewConstraintImpact(draft: ConstraintDraft): Promise<ActionResult<ImpactPreview>> {
  const ctx = await getContext();
  if (!isTeacherRole(ctx)) return fail("Seul un enseignant ou un vacataire saisit ses contraintes.");
  const n = normalise(draft);
  return inTenant(ctx, async (tx): Promise<ActionResult<ImpactPreview>> => {
    const scope = await loadScope(tx, ctx);
    const settings = await loadSettings(tx, ctx, scope);
    const env = await loadImpactEnv(tx, ctx, scope, settings, [ctx.userId]);
    const impact = impactFor(env, toRow(ctx.userId, draft.periodId, n, draft.id ?? "draft"));
    return { ok: true, message: impact.summary, data: { impact, genericReason: isGenericReason(n.reason) } };
  });
}

/** Crée ou met à jour un brouillon. */
export async function saveConstraintDraft(draft: ConstraintDraft): Promise<ActionResult<{ id: string }>> {
  const ctx = await getContext();
  if (!isTeacherRole(ctx)) return fail("Seul un enseignant ou un vacataire saisit ses contraintes.");
  const n = normalise(draft);
  if (!KINDS.includes(n.kind as ConstraintKind)) return fail("Type de contrainte inconnu.", { kind: "Choisissez le type de contrainte." });
  if (!RECURRENCES.includes(n.recurrence as ConstraintRecurrence)) return fail("Récurrence inconnue.", { recurrence: "Indiquez la récurrence." });
  const hardness: ConstraintHardness = draft.hardness === "PREFERENCE" ? "PREFERENCE" : "DURE";

  return inTenant(ctx, async (tx): Promise<ActionResult<{ id: string }>> => {
    const scope = await loadScope(tx, ctx);
    const settings = await loadSettings(tx, ctx, scope);
    const env = await loadImpactEnv(tx, ctx, scope, settings, [ctx.userId]);
    const periodId = draft.periodId && env.periods.has(draft.periodId) ? draft.periodId : env.defaultPeriodId;
    const period = periodId ? env.periods.get(periodId) : undefined;
    const errors = validateConstraintDraft(
      { ...n },
      period ? { startsOn: period.startsOn.toISOString().slice(0, 10), endsOn: period.endsOn.toISOString().slice(0, 10) } : undefined,
    );
    if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);

    const profile = await tx.teacherProfile.findFirst({ where: { organizationId: ctx.organizationId, userId: ctx.userId }, select: { homeDepartmentId: true } });
    const departmentId = profile?.homeDepartmentId ?? scope.departmentIds[0];
    if (!departmentId) return fail("Aucun département de rattachement.");
    // La portée ne vise que ce qui concerne l'enseignant : ses matières, les types de séance, les groupes de ses parcours.
    if (n.scope === "MATIERE") {
      const taught = await tx.courseStaff.count({ where: { organizationId: ctx.organizationId, teacherId: ctx.userId, courseId: n.courseId ?? "none" } });
      if (!taught) return fail("Cette matière ne figure pas parmi vos enseignements.", { courseId: "Choisissez une de vos matières." });
    }
    if (n.scope === "TYPE_SEANCE" && !SESSION_KINDS.includes(n.sessionKind as SessionKind)) return fail("Type de séance inconnu.", { sessionKind: "Choisissez le type de séance concerné." });
    if (n.scope === "GROUPE") {
      const group = await tx.group.count({ where: { organizationId: ctx.organizationId, id: n.groupId ?? "none", departmentId: { in: scope.departmentIds } } });
      if (!group) return fail("Groupe introuvable.", { groupId: "Choisissez un groupe de votre département." });
    }
    const impact = impactFor(env, toRow(ctx.userId, periodId, n, draft.id ?? "draft"));
    const data = {
      periodId, kind: n.kind as ConstraintKind, recurrence: n.recurrence as ConstraintRecurrence, hardness,
      weekdays: n.weekdays, startMinute: n.startMinute, endMinute: n.endMinute, value: n.value,
      startsOn: asDate(n.startsOn), endsOn: asDate(n.endsOn), reason: n.reason, estimatedImpact: impactJson(impact),
      scope: n.scope, courseId: n.scope === "MATIERE" ? n.courseId : null, sessionKind: n.scope === "TYPE_SEANCE" ? (n.sessionKind as SessionKind) : null, groupId: n.scope === "GROUPE" ? n.groupId : null,
    };
    if (draft.id) {
      const res = await tx.teacherConstraint.updateMany({ where: { id: draft.id, organizationId: ctx.organizationId, teacherId: ctx.userId, status: "BROUILLON" }, data });
      if (!res.count) return fail("Seul un de vos brouillons peut être modifié.");
      await writeAudit(tx, ctx, "constraint.update", "TeacherConstraint", draft.id);
      done();
      return { ok: true, message: "Brouillon enregistré.", data: { id: draft.id } };
    }
    const created = await tx.teacherConstraint.create({ data: { organizationId: ctx.organizationId, departmentId, teacherId: ctx.userId, status: "BROUILLON", ...data } });
    await writeAudit(tx, ctx, "constraint.create", "TeacherConstraint", created.id);
    done();
    return { ok: true, message: "Brouillon enregistré.", data: { id: created.id } };
  });
}

export async function deleteConstraintDraft(id: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const res = await tx.teacherConstraint.deleteMany({ where: { id, organizationId: ctx.organizationId, teacherId: ctx.userId, status: "BROUILLON" } });
    if (!res.count) return fail("Seul un de vos brouillons peut être supprimé.");
    await writeAudit(tx, ctx, "constraint.delete", "TeacherConstraint", id);
    done();
    return { ok: true, message: "Brouillon supprimé." };
  });
}

interface Recipients {
  edt: string[];
  chef: string[];
}

interface StepInput {
  reason?: string;
  weight?: number;
  partialHardness?: "DURE" | "PREFERENCE";
  retained?: Plage;
}

async function applyOne(
  tx: Parameters<Parameters<typeof inTenant>[1]>[0],
  ctx: ServerContext,
  view: ConstraintView,
  env: Awaited<ReturnType<typeof loadConstraintViews>>["env"],
  circuit: { twoLevels: boolean; delaiResponsableJours: number; delaiChefJours: number },
  action: CAction,
  input: StepInput,
  recipients: Recipients,
): Promise<ActionResult> {
  const initial: Plage = { weekdays: view.weekdays, startMinute: view.startMinute, endMinute: view.endMinute };
  const res = applyTransition(
    {
      status: view.status, contestationCount: view.contestationCount, transmitted: !!view.transmittedAt, overThreshold: view.impact.overThreshold,
      twoLevels: circuit.twoLevels, overdue: !!view.deadline && new Date(view.deadline) < new Date(),
      actorRole: ctx.dbRole, actorId: ctx.userId, teacherId: view.teacherId,
    },
    action,
    { ...input, initial },
  );
  if (!res.ok) return fail(res.error, res.field ? { [res.field]: res.error } : undefined);

  const now = new Date();
  const data: Prisma.TeacherConstraintUpdateInput = { status: res.status };
  let afterLockNotice: string | null = null;

  if (action === "SUBMIT" || action === "CONTEST") {
    // La saisie est encadrée par la fenêtre du département et de la période (ConstraintWindow).
    const window = await findWindow(tx, ctx, view.departmentId, view.periodId);
    const check = canSubmitIn(window, todayIso(now));
    if (!check.allowed) return fail(check.message ?? "La fenêtre de saisie est fermée.");
    if (check.afterLock) {
      data.afterLock = true;
      afterLockNotice = check.message;
    }
    data.submittedAt = now;
    data.expiresAt = addBusinessDays(now, res.transmit ? circuit.delaiChefJours : circuit.delaiResponsableJours);
  }
  if (action === "WITHDRAW") {
    data.submittedAt = null;
    data.expiresAt = null;
  }
  if (res.contest) data.contestationCount = { increment: 1 };
  if (res.transmit) {
    data.transmittedAt = now;
    if (action === "TRANSMIT") {
      data.transmittedById = ctx.userId;
      data.transmissionNote = res.transmit.note;
      data.expiresAt = addBusinessDays(now, circuit.delaiChefJours);
    }
  }
  if (res.hardness) data.hardness = res.hardness;
  if (res.weight) data.weight = res.weight;
  if (res.retained === null) {
    data.retainedWeekdays = [];
    data.retainedStartMinute = null;
    data.retainedEndMinute = null;
  } else if (res.retained) {
    data.retainedWeekdays = res.retained.weekdays;
    data.retainedStartMinute = res.retained.startMinute;
    data.retainedEndMinute = res.retained.endMinute;
    // L'impact mémorisé est celui de la plage retenue : c'est elle qui entre dans la génération.
    data.estimatedImpact = impactJson(
      impactFor(env, { id: view.id, teacherId: view.teacherId, periodId: view.periodId, kind: view.kind, recurrence: view.recurrence, weekdays: res.retained.weekdays, startMinute: res.retained.startMinute, endMinute: res.retained.endMinute, value: view.value, startsOn: view.startsOn ? new Date(view.startsOn) : null, endsOn: view.endsOn ? new Date(view.endsOn) : null, scope: view.scope, courseId: view.courseId }),
    );
  }
  if (!data.estimatedImpact && (action === "SUBMIT" || action === "CONTEST")) data.estimatedImpact = impactJson(view.impact);

  await tx.teacherConstraint.update({ where: { id: view.id }, data });
  if (res.decision) {
    await tx.constraintDecision.create({ data: { organizationId: ctx.organizationId, constraintId: view.id, authorId: ctx.userId, outcome: res.decision.outcome, reason: res.decision.reason } });
  }
  const reasonText = str(input.reason);
  await writeAudit(tx, ctx, res.auditAction, "TeacherConstraint", view.id, {
    action,
    status: res.status,
    ...(res.decision ? { outcome: res.decision.outcome } : {}),
    ...(action === "CONTEST" ? { reason: reasonText } : {}),
    overThreshold: view.impact.overThreshold,
    ...(data.afterLock ? { afterLock: true } : {}),
  });

  const link = `/previsionnel/contraintes/${view.id}`;
  if (res.decision && action !== "TRANSMIT") {
    await notify(tx, ctx, [view.teacherId], "CONTRAINTE", `Décision sur votre contrainte : ${view.kindLabel}`, link, `${DECISION_OUTCOME_LABEL[res.decision.outcome] ?? res.decision.outcome} : ${res.decision.reason}`);
  } else if (action === "SUBMIT") {
    await notify(tx, ctx, recipients.edt, "CONTRAINTE", `Contrainte soumise : ${view.kindLabel}`, link);
  } else if (action === "TRANSMIT") {
    await notify(tx, ctx, recipients.chef, "CONTRAINTE", `Demande transmise au chef : ${view.kindLabel}`, link);
    await notify(tx, ctx, [view.teacherId], "CONTRAINTE", `Votre demande est transmise au chef de département : ${view.kindLabel}`, link);
  } else if (action === "CONTEST") {
    await notify(tx, ctx, res.status === "TRANSMISE" ? recipients.chef : recipients.edt, "CONTRAINTE", `Décision contestée : ${view.kindLabel}`, link);
  }
  const messages: Record<CAction, string> = {
    SUBMIT: `Contrainte soumise. Elle sera instruite par le responsable de l’emploi du temps avant le ${fmtDay(addBusinessDays(now, circuit.delaiResponsableJours).toISOString().slice(0, 10))}.${afterLockNotice ? ` ${afterLockNotice}` : ""}`,
    WITHDRAW: "Demande retirée, elle repasse en brouillon.",
    ACCEPT_DURE: "Contrainte acceptée comme contrainte dure. L’enseignant est notifié.",
    ACCEPT_PREFERENCE: "Contrainte acceptée comme préférence pondérée. L’enseignant est notifié.",
    ACCEPT_PARTIAL: "Contrainte acceptée en partie. L’enseignant voit la demande initiale, la plage retenue et le motif.",
    REFUSE: "Contrainte refusée. Le motif est communiqué à l’enseignant.",
    TRANSMIT: "Demande transmise au chef de département avec votre avis.",
    CONTEST: res.status === "TRANSMISE" ? "Décision contestée : la demande est de nouveau transmise au chef de département." : "Décision contestée : la demande repart en instruction.",
    EXPIRE: "Demande close comme expirée. L’enseignant est notifié.",
  };
  return { ok: true, message: messages[action] };
}

async function run(id: string, action: CAction, input: StepInput): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const { scope, settings, env, views } = await loadConstraintViews(tx, ctx, { id });
    const view = views[0];
    if (!view) return fail("Contrainte introuvable.");
    const own = view.teacherId === ctx.userId;
    if (!own && !scope.departmentIds.includes(view.departmentId)) return fail("Contrainte introuvable.");
    const edt = await usersWithRole(tx, ctx, [view.departmentId], ["RESPONSABLE_EDT"]);
    const chef = await usersWithRole(tx, ctx, [view.departmentId], ["CHEF_DEPARTEMENT"]);
    const c = settings.circuit;
    const result = await applyOne(tx, ctx, view, env, { twoLevels: c.circuit === "RESPONSABLE_PUIS_CHEF", delaiResponsableJours: c.delaiResponsableJours, delaiChefJours: c.delaiChefJours }, action, input, { edt, chef });
    if (result.ok) done();
    return result;
  });
}

export async function submitConstraint(id: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isTeacherRole(ctx)) return fail("Seul l’enseignant concerné soumet sa contrainte.");
  return run(id, "SUBMIT", {});
}

export async function submitConstraints(ids: string[]): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isTeacherRole(ctx)) return fail("Seul l’enseignant concerné soumet ses contraintes.");
  if (!ids.length) return fail("Aucune contrainte à soumettre.");
  let ok = 0;
  const errors: string[] = [];
  for (const id of ids) {
    const r = await run(id, "SUBMIT", {});
    if (r.ok) ok++;
    else errors.push(r.error);
  }
  if (!ok) return fail(errors[0] ?? "Aucune contrainte soumise.");
  return { ok: true, message: `${ok} contrainte${ok > 1 ? "s soumises" : " soumise"}.${errors.length ? ` ${errors.length} n’${errors.length > 1 ? "ont" : "a"} pas pu être soumise${errors.length > 1 ? "s" : ""} : ${errors[0]}` : ""}` };
}

export async function withdrawConstraint(id: string): Promise<ActionResult> {
  return run(id, "WITHDRAW", {});
}

export async function contestConstraint(id: string, reason: string): Promise<ActionResult> {
  return run(id, "CONTEST", { reason });
}

export interface InstructionInput {
  action: "ACCEPT_DURE" | "ACCEPT_PREFERENCE" | "ACCEPT_PARTIAL" | "REFUSE" | "TRANSMIT" | "EXPIRE";
  reason?: string;
  weight?: number | string;
  partialHardness?: "DURE" | "PREFERENCE";
  retained?: { weekdays: number[]; startMinute: number | null; endMinute: number | null };
}

/** Décision motivée : acceptation (dure, pondérée, partielle), refus, transmission au chef, ou clôture d'une demande échue. */
export async function instructConstraint(id: string, input: InstructionInput): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.instruct(ctx.dbRole) && !can.decideAsChef(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département instruisent les contraintes.");
  return run(id, input.action, {
    reason: input.reason,
    weight: num(input.weight) ?? undefined,
    partialHardness: input.partialHardness,
    retained: input.retained ? { weekdays: input.retained.weekdays.map(Number), startMinute: num(input.retained.startMinute), endMinute: num(input.retained.endMinute) } : undefined,
  });
}

/** Acceptation groupée des demandes de faible impact, avec confirmation côté interface. */
export async function acceptLowImpactConstraints(ids: string[]): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.instruct(ctx.dbRole) && !can.decideAsChef(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département instruisent les contraintes.");
  if (!ids.length) return fail("Sélectionnez au moins une demande.");
  let ok = 0;
  const skipped: string[] = [];
  for (const id of ids) {
    const r = await run(id, "ACCEPT_DURE", {});
    if (r.ok) ok++;
    else skipped.push(r.error);
  }
  if (!ok) return fail(`Aucune demande acceptée. ${skipped[0] ?? ""}`.trim());
  return { ok: true, message: `${ok} demande${ok > 1 ? "s acceptées" : " acceptée"} comme contrainte dure.${skipped.length ? ` ${skipped.length} ignorée${skipped.length > 1 ? "s" : ""} (au-dessus du seuil ou hors de votre rôle).` : ""}` };
}

/* ------------------------------------------------------------------ Fenêtres de saisie (écran 1) */

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const dayDate = (v: string) => new Date(`${v}T00:00:00.000Z`);

async function teachersOf(tx: Parameters<Parameters<typeof inTenant>[1]>[0], ctx: ServerContext, departmentId: string): Promise<string[]> {
  return usersWithRole(tx, ctx, [departmentId], ["ENSEIGNANT", "VACATAIRE"]);
}

export interface WindowInput {
  departmentId: string;
  periodId: string;
  opensOn: string;
  closesOn: string;
}

/** Ouvre la fenêtre de saisie d'un département pour un semestre ; les enseignants concernés sont notifiés. */
export async function createConstraintWindow(input: WindowInput): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.manageWindows(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département gèrent les fenêtres de saisie.");
  const errors: Record<string, string> = {};
  if (!isDay(input.opensOn)) errors.opensOn = "Indiquez la date d’ouverture.";
  if (!isDay(input.closesOn)) errors.closesOn = "Indiquez la date de fermeture.";
  if (!errors.opensOn && !errors.closesOn && input.closesOn < input.opensOn) errors.closesOn = "La fermeture doit être postérieure à l’ouverture.";
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const scope = await loadScope(tx, ctx);
    if (!scope.departmentIds.includes(input.departmentId)) return fail("Ce département n’est pas dans votre périmètre.");
    const period = await tx.period.findFirst({ where: { id: input.periodId, organizationId: ctx.organizationId }, select: { id: true, code: true, endsOn: true } });
    if (!period) return fail("Semestre introuvable.");
    if (dayDate(input.closesOn) > period.endsOn) return fail("La fermeture ne peut pas dépasser la fin du semestre.", { closesOn: "La fermeture doit tomber avant la fin du semestre." });
    const exists = await tx.constraintWindow.findFirst({ where: { departmentId: input.departmentId, periodId: input.periodId, organizationId: ctx.organizationId }, select: { id: true } });
    if (exists) return fail("Une fenêtre existe déjà pour ce département et ce semestre : prolongez-la plutôt.");
    const w = await tx.constraintWindow.create({ data: { organizationId: ctx.organizationId, departmentId: input.departmentId, periodId: input.periodId, opensOn: dayDate(input.opensOn), closesOn: dayDate(input.closesOn) } });
    await writeAudit(tx, ctx, "constraint-window.create", "ConstraintWindow", w.id, { periodId: input.periodId });
    await notify(tx, ctx, await teachersOf(tx, ctx, input.departmentId), "CONTRAINTE", `Saisie des contraintes ouverte pour le semestre ${period.code}`, "/previsionnel/contraintes", `Du ${fmtDay(input.opensOn)} au ${fmtDay(input.closesOn)}.`);
    done();
    return { ok: true, message: "Fenêtre créée. Les enseignants du département sont notifiés." };
  });
}

/** Prolonge la fermeture d'une fenêtre, avec un motif journalisé. */
export async function extendConstraintWindow(id: string, closesOn: string, reason: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.manageWindows(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département gèrent les fenêtres de saisie.");
  const text = str(reason);
  if (!isDay(closesOn)) return fail("Indiquez la nouvelle date de fermeture.", { closesOn: "Indiquez la nouvelle date de fermeture." });
  if (text.length < 10) return fail("Le motif de la prolongation est obligatoire (au moins 10 caractères).", { reason: "Indiquez pourquoi la fenêtre est prolongée." });
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const scope = await loadScope(tx, ctx);
    const w = await tx.constraintWindow.findFirst({ where: { id, organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds } }, include: { period: { select: { code: true, endsOn: true } } } });
    if (!w) return fail("Fenêtre introuvable.");
    if (w.lockedAt) return fail("Le jeu de contraintes est verrouillé : déverrouillez-le avant de prolonger la fenêtre.");
    if (dayDate(closesOn) <= w.closesOn) return fail("La nouvelle fermeture doit être postérieure à l’actuelle.", { closesOn: "Choisissez une date postérieure à la fermeture actuelle." });
    if (dayDate(closesOn) > w.period.endsOn) return fail("La fermeture ne peut pas dépasser la fin du semestre.", { closesOn: "La fermeture doit tomber avant la fin du semestre." });
    await tx.constraintWindow.update({ where: { id }, data: { closesOn: dayDate(closesOn) } });
    await writeAudit(tx, ctx, "constraint-window.extend", "ConstraintWindow", id, { from: w.closesOn.toISOString().slice(0, 10), to: closesOn, reason: text });
    await notify(tx, ctx, await teachersOf(tx, ctx, w.departmentId), "CONTRAINTE", `Saisie des contraintes prolongée (semestre ${w.period.code})`, "/previsionnel/contraintes", `Nouvelle fermeture le ${fmtDay(closesOn)}. ${text}`);
    done();
    return { ok: true, message: `Fenêtre prolongée jusqu’au ${fmtDay(closesOn)}.` };
  });
}

/** Verrouille le jeu de contraintes : toute demande suivante est marquée « après verrouillage ». Le déverrouillage exige un motif. */
export async function setConstraintWindowLock(id: string, locked: boolean, reason?: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.manageWindows(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département gèrent les fenêtres de saisie.");
  const text = str(reason);
  if (!locked && text.length < 10) return fail("Le motif de la réouverture est obligatoire (au moins 10 caractères).", { reason: "Indiquez pourquoi le jeu de contraintes est rouvert." });
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const scope = await loadScope(tx, ctx);
    const w = await tx.constraintWindow.findFirst({ where: { id, organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds } }, include: { period: { select: { code: true } } } });
    if (!w) return fail("Fenêtre introuvable.");
    if (locked && w.lockedAt) return fail("Le jeu de contraintes est déjà verrouillé.");
    if (!locked && !w.lockedAt) return fail("Le jeu de contraintes n’est pas verrouillé.");
    await tx.constraintWindow.update({ where: { id }, data: locked ? { lockedAt: new Date(), lockedById: ctx.userId } : { lockedAt: null, lockedById: null } });
    await writeAudit(tx, ctx, locked ? "constraint-window.lock" : "constraint-window.unlock", "ConstraintWindow", id, locked ? undefined : { reason: text });
    await notify(tx, ctx, await teachersOf(tx, ctx, w.departmentId), "CONTRAINTE", locked ? `Jeu de contraintes verrouillé (semestre ${w.period.code})` : `Jeu de contraintes rouvert (semestre ${w.period.code})`, "/previsionnel/contraintes", locked ? "Toute nouvelle demande sera marquée comme déposée après le verrouillage." : text);
    done();
    return { ok: true, message: locked ? "Jeu de contraintes verrouillé : plus aucune modification sans réouverture motivée." : "Jeu de contraintes rouvert, le motif est journalisé." };
  });
}

/** Relance les enseignants qui n'ont encore rien soumis sur la période de la fenêtre. */
export async function remindNonRespondents(id: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.manageWindows(ctx.dbRole)) return fail("Seuls le responsable de l’emploi du temps et le chef de département gèrent les fenêtres de saisie.");
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const scope = await loadScope(tx, ctx);
    const w = await tx.constraintWindow.findFirst({ where: { id, organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds } }, include: { period: { select: { code: true } } } });
    if (!w) return fail("Fenêtre introuvable.");
    const teachers = await teachersOf(tx, ctx, w.departmentId);
    const answered = await tx.teacherConstraint.findMany({ where: { organizationId: ctx.organizationId, departmentId: w.departmentId, periodId: w.periodId, status: { not: "BROUILLON" } }, select: { teacherId: true } });
    const done_ = new Set(answered.map((a) => a.teacherId));
    const targets = teachers.filter((t) => !done_.has(t));
    if (!targets.length) return { ok: true, message: "Tous les enseignants ont déjà répondu : aucune relance à envoyer." };
    await notify(tx, ctx, targets, "CONTRAINTE", `Rappel : saisie des contraintes du semestre ${w.period.code}`, "/previsionnel/contraintes", `La fenêtre ferme le ${fmtDay(w.closesOn.toISOString().slice(0, 10))}.`);
    await writeAudit(tx, ctx, "constraint-window.remind", "ConstraintWindow", id, { recipients: targets.length });
    done();
    return { ok: true, message: `${targets.length} enseignant${targets.length > 1 ? "s relancés" : " relancé"}.` };
  });
}
