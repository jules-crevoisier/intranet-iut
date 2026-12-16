"use server";

import { revalidatePath } from "next/cache";
import type { ConstraintHardness, ConstraintKind, ConstraintRecurrence, Prisma } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { fail, num, str, type ActionResult } from "./action-types";
import {
  applyTransition, isGenericReason, NEW_WORKFLOW, validateConstraintDraft,
  type CAction, type CStatus, type Plage, type Workflow,
} from "./lib/constraint-workflow";
import type { ImpactResult } from "./lib/impact";
import { can } from "./lib/permissions";
import { impactFor, loadConstraintViews, loadImpactEnv, type ConstraintView } from "./server/constraints";
import { notify, usersWithRole, writeAudit } from "./server/helpers";
import { loadScope, loadSettings } from "./server/scope";

const done = () => revalidatePath("/previsionnel", "layout");

const KINDS: ConstraintKind[] = ["INDISPONIBILITE", "PLAGE_SOUHAITEE", "MAX_HEURES_JOUR", "MAX_JOURS_SEMAINE", "PAS_DE_COURS_TARDIF", "REGROUPEMENT_JOURS", "AUTRE"];
const RECURRENCES: ConstraintRecurrence[] = ["PONCTUELLE", "HEBDOMADAIRE", "TOUTES_LES_SEMAINES_PAIRES", "TOUTES_LES_SEMAINES_IMPAIRES", "PERIODE"];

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
  };
}

function toRow(teacherId: string, periodId: string | null, n: ReturnType<typeof normalise>, id = "draft") {
  return { id, teacherId, periodId, kind: n.kind, recurrence: n.recurrence, weekdays: n.weekdays, startMinute: n.startMinute, endMinute: n.endMinute, value: n.value, startsOn: asDate(n.startsOn), endsOn: asDate(n.endsOn) };
}

function impactJson(impact: ImpactResult, wf: Workflow): Prisma.InputJsonValue {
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
      workflow: wf,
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
      { ...n, startsOn: n.startsOn, endsOn: n.endsOn },
      period ? { startsOn: period.startsOn.toISOString().slice(0, 10), endsOn: period.endsOn.toISOString().slice(0, 10) } : undefined,
    );
    if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);

    const profile = await tx.teacherProfile.findFirst({ where: { organizationId: ctx.organizationId, userId: ctx.userId }, select: { homeDepartmentId: true } });
    const departmentId = profile?.homeDepartmentId ?? scope.departmentIds[0];
    if (!departmentId) return fail("Aucun département de rattachement.");
    const impact = impactFor(env, toRow(ctx.userId, periodId, n, draft.id ?? "draft"));
    const data = {
      periodId, kind: n.kind as ConstraintKind, recurrence: n.recurrence as ConstraintRecurrence, hardness,
      weekdays: n.weekdays, startMinute: n.startMinute, endMinute: n.endMinute, value: n.value,
      startsOn: asDate(n.startsOn), endsOn: asDate(n.endsOn), reason: n.reason, estimatedImpact: impactJson(impact, NEW_WORKFLOW),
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

async function applyOne(
  tx: Parameters<Parameters<typeof inTenant>[1]>[0],
  ctx: ServerContext,
  view: ConstraintView,
  env: Awaited<ReturnType<typeof loadConstraintViews>>["env"],
  twoLevels: boolean,
  action: CAction,
  input: { reason?: string; weight?: number; partialHardness?: "DURE" | "PREFERENCE"; retained?: Plage },
  departmentUsers: { edt: string[]; chef: string[] },
): Promise<ActionResult> {
  const initial: Plage = view.workflow.partial?.initial ?? { weekdays: view.weekdays, startMinute: view.startMinute, endMinute: view.endMinute };
  const res = applyTransition(
    { status: view.status, workflow: view.workflow, overThreshold: view.impact.overThreshold, twoLevels, actorRole: ctx.dbRole, actorId: ctx.userId, teacherId: view.teacherId },
    action,
    { ...input, initial, escalateToChef: false },
  );
  if (!res.ok) return fail(res.error, res.field ? { [res.field]: res.error } : undefined);

  const retained = res.retained;
  const impact = retained
    ? impactFor(env, { id: view.id, teacherId: view.teacherId, periodId: null, kind: view.kind, recurrence: view.recurrence, weekdays: retained.weekdays, startMinute: retained.startMinute, endMinute: retained.endMinute, value: view.value, startsOn: view.startsOn ? new Date(view.startsOn) : null, endsOn: view.endsOn ? new Date(view.endsOn) : null })
    : view.impact;
  const wf = res.workflow;
  await tx.teacherConstraint.update({
    where: { id: view.id },
    data: {
      status: res.status as CStatus,
      ...(res.hardness ? { hardness: res.hardness } : {}),
      ...(res.weight ? { weight: res.weight } : {}),
      ...(retained ? { weekdays: retained.weekdays, startMinute: retained.startMinute, endMinute: retained.endMinute } : {}),
      ...(action === "SUBMIT" ? { submittedAt: new Date() } : {}),
      ...(action === "CONTEST" ? { submittedAt: new Date() } : {}),
      estimatedImpact: impactJson(impact, wf),
    },
  });
  if (res.decision) {
    await tx.constraintDecision.create({ data: { organizationId: ctx.organizationId, constraintId: view.id, authorId: ctx.userId, outcome: res.decision.outcome, reason: res.decision.reason } });
  }
  const reasonText = str(input.reason);
  await writeAudit(tx, ctx, res.auditAction, "TeacherConstraint", view.id, {
    action,
    status: res.status,
    ...(res.decision ? { outcome: res.decision.outcome } : {}),
    ...(action === "TRANSMIT" || action === "CONTEST" ? { reason: reasonText } : {}),
    overThreshold: view.impact.overThreshold,
  });

  const link = `/previsionnel/contraintes/${view.id}`;
  if (res.decision) {
    await notify(tx, ctx, [view.teacherId], "CONTRAINTE", `Décision sur votre contrainte : ${view.kindLabel}`, link, `${res.decision.outcome === "REFUSEE" ? "Refusée" : "Acceptée"} : ${res.decision.reason}`);
  } else if (action === "SUBMIT") {
    await notify(tx, ctx, departmentUsers.edt, "CONTRAINTE", `Contrainte soumise : ${view.kindLabel}`, link);
  } else if (action === "TRANSMIT") {
    await notify(tx, ctx, departmentUsers.chef, "CONTRAINTE", `Demande transmise au chef : ${view.kindLabel}`, link);
  } else if (action === "CONTEST") {
    await notify(tx, ctx, wf.stage === "CHEF" ? departmentUsers.chef : departmentUsers.edt, "CONTRAINTE", `Décision contestée : ${view.kindLabel}`, link);
  }
  const messages: Record<CAction, string> = {
    SUBMIT: "Contrainte soumise. Elle sera instruite par le responsable de l’emploi du temps.",
    WITHDRAW: "Demande retirée, elle repasse en brouillon.",
    ACCEPT_DURE: "Contrainte acceptée comme contrainte dure. L’enseignant est notifié.",
    ACCEPT_PREFERENCE: "Contrainte acceptée comme préférence pondérée. L’enseignant est notifié.",
    ACCEPT_PARTIAL: "Contrainte acceptée en partie. L’enseignant voit la demande initiale, la décision et son motif.",
    REFUSE: "Contrainte refusée. Le motif est communiqué à l’enseignant.",
    TRANSMIT: "Demande transmise au chef de département avec votre avis.",
    CONTEST: wf.stage === "CHEF" ? "Décision contestée : la demande est transmise au chef de département." : "Décision contestée : la demande repart en instruction.",
  };
  return { ok: true, message: messages[action] };
}

async function run(
  id: string,
  action: CAction,
  input: { reason?: string; weight?: number; partialHardness?: "DURE" | "PREFERENCE"; retained?: Plage },
): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const { scope, settings, env, views } = await loadConstraintViews(tx, ctx, { id });
    const view = views[0];
    if (!view) return fail("Contrainte introuvable.");
    const own = view.teacherId === ctx.userId;
    if (!own && !scope.departmentIds.includes(view.departmentId)) return fail("Contrainte introuvable.");
    const edt = await usersWithRole(tx, ctx, [view.departmentId], ["RESPONSABLE_EDT", "ADMIN"]);
    const chef = await usersWithRole(tx, ctx, [view.departmentId], ["CHEF_DEPARTEMENT", "ADMIN"]);
    const result = await applyOne(tx, ctx, view, env, settings.circuit.circuit === "RESPONSABLE_PUIS_CHEF", action, input, { edt, chef });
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
  return { ok: true, message: `${ok} contrainte${ok > 1 ? "s soumises" : " soumise"}.${errors.length ? ` ${errors.length} n’${errors.length > 1 ? "ont" : "a"} pas pu être soumise${errors.length > 1 ? "s" : ""}.` : ""}` };
}

export async function withdrawConstraint(id: string): Promise<ActionResult> {
  return run(id, "WITHDRAW", {});
}

export async function contestConstraint(id: string, reason: string): Promise<ActionResult> {
  return run(id, "CONTEST", { reason });
}

export interface InstructionInput {
  action: "ACCEPT_DURE" | "ACCEPT_PREFERENCE" | "ACCEPT_PARTIAL" | "REFUSE" | "TRANSMIT";
  reason?: string;
  weight?: number | string;
  partialHardness?: "DURE" | "PREFERENCE";
  retained?: { weekdays: number[]; startMinute: number | null; endMinute: number | null };
}

/** Décision motivée : acceptation (dure, pondérée, partielle), refus ou transmission au chef. */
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
