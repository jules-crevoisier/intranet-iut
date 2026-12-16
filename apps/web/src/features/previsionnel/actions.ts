"use server";

import { revalidatePath } from "next/cache";
import type { EvaluationKind, Prisma, ReductionKind, RoomType, SessionKind, WishKind } from "@nexus/db";
import { getContext, inTenant } from "@/server/context";
import { fail, num, str, type ActionResult } from "./action-types";
import { validateCoefficients } from "./lib/hetd";
import { can } from "./lib/permissions";
import { findCycle, moveTo, sortItems } from "./lib/progression";
import { lockBlockers } from "./lib/quality";
import { SETTING_CIRCUIT, SETTING_HETD, validateCircuitSettings, type CircuitSettings } from "./lib/settings";
import { COURSE_LEVEL_LABEL } from "./lib/labels";
import { loadMaquette } from "./server/courses";
import { loadCourseDetail } from "./server/course-detail";
import { loadScope } from "./server/scope";
import { notify, saveSetting, usersWithRole, writeAudit } from "./server/helpers";

const done = () => revalidatePath("/previsionnel", "layout");

const SESSION_KINDS: SessionKind[] = ["CM", "TD", "TP", "PTUT", "EVALUATION", "SAE", "AUTRE"];
const EVAL_KINDS: EvaluationKind[] = ["DS", "CONTROLE_CONTINU", "TP_NOTE", "ORAL", "PROJET", "SAE", "AUTRE"];
const ROOM_TYPES: RoomType[] = ["AMPHI", "SALLE_TD", "SALLE_INFO", "LABO", "STUDIO", "AUTRE"];
const WISH_KINDS: WishKind[] = ["JOUR_PREFERE", "JOUR_A_EVITER", "PLAGE_PREFEREE", "PLAGE_A_EVITER", "SALLE_PREFEREE", "ENCHAINEMENT"];

/* ------------------------------------------------------------------ Fiche : informations */

export interface CourseInfoInput {
  title: string;
  hoursCm: unknown;
  hoursTd: unknown;
  hoursTp: unknown;
  hoursPtut: unknown;
  sessionMinutes: unknown;
  groupsTd: unknown;
  groupsTp: unknown;
  /** Coefficient par UE ; vide = aucune participation. */
  coefficients: { teachingUnitId: string; coefficient: unknown }[];
}

export async function updateCourseInfo(courseId: string, input: CourseInfoInput): Promise<ActionResult> {
  const ctx = await getContext();
  const errors: Record<string, string> = {};
  const title = str(input.title);
  if (title.length < 3 || title.length > 150) errors.title = "L’intitulé comporte de 3 à 150 caractères.";
  const hours: Record<string, number> = {};
  for (const [k, label] of [["hoursCm", "CM"], ["hoursTd", "TD"], ["hoursTp", "TP"], ["hoursPtut", "PTUT"]] as const) {
    const n = num(input[k]) ?? 0;
    if (n < 0 || n > 1000) errors[k] = `Le volume ${label} est un nombre d’heures positif.`;
    hours[k] = n;
  }
  if (!errors.hoursCm && !errors.hoursTd && !errors.hoursTp && !errors.hoursPtut && Object.values(hours).every((h) => h === 0)) {
    errors.hoursCm = "Saisissez au moins un volume horaire supérieur à 0.";
  }
  const sessionMinutes = num(input.sessionMinutes);
  if (sessionMinutes == null || !Number.isInteger(sessionMinutes) || sessionMinutes < 30 || sessionMinutes > 480) {
    errors.sessionMinutes = "La durée de séance est comprise entre 30 minutes et 8 heures.";
  }
  const groupsTd = num(input.groupsTd);
  const groupsTp = num(input.groupsTp);
  if (groupsTd == null || !Number.isInteger(groupsTd) || groupsTd < 1 || groupsTd > 30) errors.groupsTd = "Indiquez un nombre entier de groupes de TD, au moins 1.";
  if (groupsTp == null || !Number.isInteger(groupsTp) || groupsTp < 1 || groupsTp > 30) errors.groupsTp = "Indiquez un nombre entier de groupes de TP, au moins 1.";
  const coefs: { teachingUnitId: string; coefficient: number | null }[] = [];
  for (const c of input.coefficients ?? []) {
    const n = num(c.coefficient);
    if (c.coefficient !== "" && c.coefficient != null && (n == null || n < 0)) errors[`coef-${c.teachingUnitId}`] = "Le coefficient est un nombre positif ou nul.";
    coefs.push({ teachingUnitId: String(c.teachingUnitId), coefficient: n });
  }
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);

  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier cette fiche.");
    await tx.course.update({
      where: { id: courseId },
      data: {
        title,
        hoursCm: hours.hoursCm,
        hoursTd: hours.hoursTd,
        hoursTp: hours.hoursTp,
        hoursPtut: hours.hoursPtut,
        sessionMinutes: sessionMinutes!,
        groupsTd: groupsTd!,
        groupsTp: groupsTp!,
      },
    });
    const valid = new Set(d.coefficients.map((c) => c.teachingUnitId));
    for (const c of coefs) {
      if (!valid.has(c.teachingUnitId)) continue;
      if (c.coefficient == null) {
        await tx.courseCoefficient.deleteMany({ where: { courseId, teachingUnitId: c.teachingUnitId, organizationId: ctx.organizationId } });
      } else {
        await tx.courseCoefficient.upsert({
          where: { courseId_teachingUnitId: { courseId, teachingUnitId: c.teachingUnitId } },
          update: { coefficient: c.coefficient },
          create: { organizationId: ctx.organizationId, courseId, teachingUnitId: c.teachingUnitId, coefficient: c.coefficient },
        });
      }
    }
    await writeAudit(tx, ctx, "course.update", "Course", courseId, {
      before: { ...d.hours, sessionMinutes: d.sessionMinutes, groupsTd: d.groupsTd, groupsTp: d.groupsTp },
      after: { CM: hours.hoursCm!, TD: hours.hoursTd!, TP: hours.hoursTp!, PTUT: hours.hoursPtut!, sessionMinutes: sessionMinutes!, groupsTd: groupsTd!, groupsTp: groupsTp! },
    });
    done();
    return { ok: true, message: "Informations enregistrées." };
  });
}

/* ------------------------------------------------------------------ Fiche : niveaux de validation */

export type LevelAction = "SUBMIT" | "VALIDATE" | "RETURN" | "LOCK" | "UNLOCK" | "DEACTIVATE";

export async function changeCourseLevel(courseId: string, action: LevelAction, comment?: string): Promise<ActionResult> {
  const ctx = await getContext();
  const text = str(comment);
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    const label = `${d.code} – ${d.title}`;
    const leads = await tx.courseStaff.findMany({ where: { courseId, organizationId: ctx.organizationId, lead: true }, select: { teacherId: true } });
    const link = `/previsionnel/matieres/${courseId}`;
    const now = new Date();

    switch (action) {
      case "SUBMIT": {
        if (!d.perms.submit) return fail("Vous ne pouvez pas soumettre cette fiche : seul son responsable le peut, tant qu’elle est en brouillon.");
        const blocking = d.issues.filter((i) => i.severity === "error");
        if (blocking.length) return fail(`La fiche est incomplète. ${blocking.map((i) => i.message).join(" ")}`);
        await tx.course.update({ where: { id: courseId }, data: { status: "A_VALIDER", submittedAt: now, statusComment: null } });
        await writeAudit(tx, ctx, "course.submit", "Course", courseId);
        await notify(tx, ctx, await usersWithRole(tx, ctx, [d.departmentId], ["RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"]), "SYSTEME", `Fiche à valider : ${label}`, link);
        done();
        return { ok: true, message: "Fiche soumise à validation." };
      }
      case "VALIDATE": {
        if (!d.perms.validate) return fail("Seul un responsable de formation ou le chef de département peut valider une fiche soumise.");
        await tx.course.update({ where: { id: courseId }, data: { status: "VALIDEE", validatedAt: now, validatedById: ctx.userId, statusComment: text || null } });
        await writeAudit(tx, ctx, "course.validate", "Course", courseId);
        await notify(tx, ctx, leads.map((l) => l.teacherId), "SYSTEME", `Fiche validée : ${label}`, link);
        done();
        return { ok: true, message: "Fiche validée." };
      }
      case "RETURN": {
        if (!d.perms.validate) return fail("Seul un responsable de formation ou le chef de département peut renvoyer une fiche soumise.");
        if (text.length < 10) return fail("Le commentaire de renvoi est obligatoire (au moins 10 caractères).", { comment: "Expliquez ce qu’il faut corriger." });
        await tx.course.update({ where: { id: courseId }, data: { status: "BROUILLON", submittedAt: null, statusComment: text } });
        await writeAudit(tx, ctx, "course.return", "Course", courseId, { comment: text });
        await notify(tx, ctx, leads.map((l) => l.teacherId), "SYSTEME", `Fiche renvoyée : ${label}`, link, text);
        done();
        return { ok: true, message: "Fiche renvoyée au responsable de la matière." };
      }
      case "LOCK": {
        if (!d.perms.lock) return fail("Seul le responsable de l’emploi du temps peut verrouiller une fiche validée.");
        const blockers = lockBlockers(d.issues);
        if (blockers.length) return fail(`Verrouillage refusé. ${blockers.map((b) => b.message).join(" ")}`);
        await tx.course.update({ where: { id: courseId }, data: { status: "VERROUILLEE", lockedAt: now, lockedById: ctx.userId } });
        await writeAudit(tx, ctx, "course.lock", "Course", courseId);
        await notify(tx, ctx, leads.map((l) => l.teacherId), "SYSTEME", `Matière verrouillée : ${label}`, link);
        done();
        return { ok: true, message: "Matière verrouillée." };
      }
      case "UNLOCK": {
        if (!d.perms.unlock) return fail("Seuls le responsable de l’emploi du temps et le chef de département peuvent déverrouiller une matière.");
        if (text.length < 10) return fail("Le motif du déverrouillage est obligatoire (au moins 10 caractères).", { comment: "Indiquez pourquoi la matière est rouverte." });
        await tx.course.update({ where: { id: courseId }, data: { status: "VALIDEE", lockedAt: null, lockedById: null, statusComment: text } });
        await writeAudit(tx, ctx, "course.unlock", "Course", courseId, { reason: text });
        await notify(tx, ctx, leads.map((l) => l.teacherId), "SYSTEME", `Matière rouverte : ${label}`, link, text);
        done();
        return { ok: true, message: "Matière déverrouillée, le motif est journalisé." };
      }
      case "DEACTIVATE": {
        if (!can.validate(ctx.dbRole) || d.level === "VERROUILLEE") return fail("Seul un responsable de formation ou le chef de département peut mettre une matière hors service, et pas si elle est verrouillée.");
        await tx.course.update({ where: { id: courseId }, data: { status: "HORS_SERVICE", statusComment: text || null } });
        await writeAudit(tx, ctx, "course.deactivate", "Course", courseId);
        done();
        return { ok: true, message: "Matière mise hors service." };
      }
    }
  });
}

export async function requestCourseReopen(courseId: string, reason: string): Promise<ActionResult> {
  const ctx = await getContext();
  const text = str(reason);
  if (text.length < 10) return fail("Le motif est obligatoire (au moins 10 caractères).", { reason: "Indiquez ce qui doit être modifié et pourquoi." });
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.requestReopen) return fail("La réouverture ne se demande que pour une matière verrouillée.");
    await writeAudit(tx, ctx, "course.reopen-request", "Course", courseId, { reason: text });
    await notify(tx, ctx, await usersWithRole(tx, ctx, [d.departmentId], ["RESPONSABLE_EDT", "CHEF_DEPARTEMENT"]), "SYSTEME", `Demande de réouverture : ${d.code} – ${d.title}`, `/previsionnel/matieres/${courseId}`, text);
    done();
    return { ok: true, message: "Demande de réouverture envoyée au responsable de l’emploi du temps et au chef de département." };
  });
}

/* ------------------------------------------------------------------ Équipe et répartition */

export interface StaffInput {
  teacherId: string;
  lead: boolean;
  hoursCm: unknown;
  hoursTd: unknown;
  hoursTp: unknown;
  hoursPtut: unknown;
  groupsTd: unknown;
  groupsTp: unknown;
  /** Co-enseignement : plusieurs intervenants simultanés ; coTeachingShare est la part comptée au service (0 à 1). */
  coTeaching?: boolean;
  coTeachingShare?: unknown;
}

export async function saveCourseStaff(courseId: string, rows: StaffInput[]): Promise<ActionResult> {
  const ctx = await getContext();
  const errors: Record<string, string> = {};
  const clean: { teacherId: string; lead: boolean; cm: number; td: number; tp: number; ptut: number; gTd: number; gTp: number; co: boolean; share: number }[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    if (seen.has(r.teacherId)) errors[`row-${i}`] = "Cet intervenant figure déjà dans la liste.";
    seen.add(r.teacherId);
    const vals = [r.hoursCm, r.hoursTd, r.hoursTp, r.hoursPtut].map((v) => num(v) ?? 0);
    if (vals.some((v) => v < 0 || v > 1000)) errors[`row-${i}`] = "Les heures sont des nombres positifs.";
    const g = [num(r.groupsTd) ?? 0, num(r.groupsTp) ?? 0];
    if (g.some((v) => !Number.isInteger(v) || v < 0 || v > 30)) errors[`row-${i}`] = "Les groupes sont des nombres entiers.";
    const co = !!r.coTeaching;
    const share = co ? (num(r.coTeachingShare) ?? NaN) : 1;
    if (co && (!Number.isFinite(share) || share <= 0 || share > 1)) errors[`row-${i}`] = "La part comptée en co-enseignement est un nombre entre 0 (exclu) et 1 : 0,5 pour la moitié des heures.";
    clean.push({ teacherId: r.teacherId, lead: !!r.lead, cm: vals[0]!, td: vals[1]!, tp: vals[2]!, ptut: vals[3]!, gTd: g[0]!, gTp: g[1]!, co, share: Number.isFinite(share) ? share : 1 });
  });
  if (clean.filter((c) => c.lead).length > 1) errors.lead = "Une matière a un seul responsable.";
  if (Object.keys(errors).length) return fail("La répartition contient des erreurs.", errors);

  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.distribute) return fail(d.perms.reason ?? "Vous ne pouvez pas répartir les heures de cette matière.");
    const teachers = await tx.user.findMany({
      where: { organizationId: ctx.organizationId, id: { in: clean.map((c) => c.teacherId) }, teacherProfile: { isNot: null } },
      select: { id: true },
    });
    if (teachers.length !== clean.length) return fail("Un intervenant ne figure pas dans l’annuaire des enseignants.");
    await tx.courseStaff.deleteMany({ where: { courseId, organizationId: ctx.organizationId, teacherId: { notIn: clean.map((c) => c.teacherId) } } });
    const before = new Map(d.staff.map((s) => [s.teacherId, s]));
    for (const c of clean) {
      await tx.courseStaff.upsert({
        where: { courseId_teacherId: { courseId, teacherId: c.teacherId } },
        update: { lead: c.lead, hoursCm: c.cm, hoursTd: c.td, hoursTp: c.tp, hoursPtut: c.ptut, groupsTd: c.gTd, groupsTp: c.gTp, coTeaching: c.co, coTeachingShare: c.share },
        create: { organizationId: ctx.organizationId, courseId, teacherId: c.teacherId, lead: c.lead, hoursCm: c.cm, hoursTd: c.td, hoursTp: c.tp, hoursPtut: c.ptut, groupsTd: c.gTd, groupsTp: c.gTp, coTeaching: c.co, coTeachingShare: c.share },
      });
    }
    const changed = clean.filter((c) => {
      const b = before.get(c.teacherId);
      return !b || b.hours.CM !== c.cm || b.hours.TD !== c.td || b.hours.TP !== c.tp || b.hours.PTUT !== c.ptut || b.coTeaching !== c.co || b.coTeachingShare !== c.share;
    });
    await notify(tx, ctx, changed.map((c) => c.teacherId), "SYSTEME", `Heures réparties à votre nom : ${d.code} – ${d.title}`, "/previsionnel/services");
    await writeAudit(tx, ctx, "course.staff.save", "Course", courseId, { teachers: clean.length });
    // Avertissement (PRE-CA-01) : l'enregistrement reste possible.
    const gaps: string[] = [];
    for (const [t, key] of [["CM", "cm"], ["TD", "td"], ["TP", "tp"], ["PTUT", "ptut"]] as const) {
      const sum = clean.reduce((s, c) => s + c[key], 0);
      const diff = Math.round((d.hours[t] - sum) * 100) / 100;
      if (diff !== 0) gaps.push(`${t} : ${diff > 0 ? `${diff} h non réparties` : `${-diff} h de trop`}`);
    }
    done();
    return {
      ok: true,
      message: gaps.length
        ? `Répartition enregistrée. Attention, écart avec le volume de la matière (${gaps.join(" ; ")}).`
        : "Répartition enregistrée, elle correspond au volume de la matière.",
    };
  });
}

/* ------------------------------------------------------------------ Progression */

export interface ProgressionInput {
  title: string;
  kind: string;
  durationMinutes: unknown;
  isEvaluation: boolean;
  evaluationKind?: string;
}

function validateProgression(
  i: ProgressionInput,
): { ok: true; value: { title: string; kind: SessionKind; durationMinutes: number; isEvaluation: boolean; evaluationKind: EvaluationKind | null } } | ReturnType<typeof fail> {
  const errors: Record<string, string> = {};
  const title = str(i.title);
  if (title.length < 3 || title.length > 150) errors.title = "Le titre comporte de 3 à 150 caractères.";
  const duration = num(i.durationMinutes);
  if (duration == null || !Number.isInteger(duration) || duration < 15 || duration > 480) errors.durationMinutes = "La durée est comprise entre 15 minutes et 8 heures.";
  const isEvaluation = !!i.isEvaluation;
  let kind = i.kind as SessionKind;
  if (isEvaluation) kind = "EVALUATION";
  if (!SESSION_KINDS.includes(kind)) errors.kind = "Choisissez le type de séance.";
  const evaluationKind = isEvaluation ? ((i.evaluationKind ?? "AUTRE") as EvaluationKind) : null;
  if (evaluationKind && !EVAL_KINDS.includes(evaluationKind)) errors.evaluationKind = "Choisissez la forme d’évaluation.";
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);
  return { ok: true, value: { title, kind, durationMinutes: duration!, isEvaluation, evaluationKind } };
}

async function renumber(tx: Prisma.TransactionClient, orderedIds: string[]) {
  // Deux passes : la contrainte d'unicité (courseId, position) interdit les permutations directes.
  for (let i = 0; i < orderedIds.length; i++) await tx.progressionItem.update({ where: { id: orderedIds[i]! }, data: { position: -(i + 1) } });
  for (let i = 0; i < orderedIds.length; i++) await tx.progressionItem.update({ where: { id: orderedIds[i]! }, data: { position: i + 1 } });
}

export async function addProgressionItem(courseId: string, input: ProgressionInput): Promise<ActionResult> {
  const ctx = await getContext();
  const v = validateProgression(input);
  if (!v.ok) return v;
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const last = await tx.progressionItem.aggregate({ where: { courseId, organizationId: ctx.organizationId }, _max: { position: true } });
    const item = await tx.progressionItem.create({ data: { organizationId: ctx.organizationId, courseId, position: (last._max.position ?? 0) + 1, ...v.value } });
    await writeAudit(tx, ctx, "progression.add", "ProgressionItem", item.id);
    done();
    return { ok: true, message: "Séance ajoutée à la fin de la progression." };
  });
}

export async function updateProgressionItem(courseId: string, itemId: string, input: ProgressionInput): Promise<ActionResult> {
  const ctx = await getContext();
  const v = validateProgression(input);
  if (!v.ok) return v;
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const res = await tx.progressionItem.updateMany({ where: { id: itemId, courseId, organizationId: ctx.organizationId }, data: v.value });
    if (!res.count) return fail("Séance introuvable.");
    await writeAudit(tx, ctx, "progression.update", "ProgressionItem", itemId);
    done();
    return { ok: true, message: "Séance modifiée." };
  });
}

export async function deleteProgressionItem(courseId: string, itemId: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const res = await tx.progressionItem.deleteMany({ where: { id: itemId, courseId, organizationId: ctx.organizationId } });
    if (!res.count) return fail("Séance introuvable.");
    const rest = await tx.progressionItem.findMany({ where: { courseId, organizationId: ctx.organizationId }, orderBy: { position: "asc" }, select: { id: true } });
    await renumber(tx, rest.map((r) => r.id));
    await writeAudit(tx, ctx, "progression.delete", "ProgressionItem", itemId);
    done();
    return { ok: true, message: "Séance supprimée, les rangs ont été renumérotés." };
  });
}

/** Déplace une séance au rang demandé (base 1). Utilisé par « Monter », « Descendre » et « Déplacer à la position… ». */
export async function moveProgressionItem(courseId: string, itemId: string, toPosition: number): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const items = sortItems(await tx.progressionItem.findMany({ where: { courseId, organizationId: ctx.organizationId }, select: { id: true, position: true } }));
    const target = Number(toPosition);
    if (!Number.isInteger(target) || target < 1 || target > items.length) return fail(`Indiquez une position comprise entre 1 et ${items.length}.`);
    const ids = items.map((i) => i.id);
    if (!ids.includes(itemId)) return fail("Séance introuvable.");
    const next = moveTo(ids, itemId, target - 1);
    if (next.every((id, i) => id === ids[i])) return { ok: true, message: `La séance est déjà en position ${target}.` };
    await renumber(tx, next);
    await writeAudit(tx, ctx, "progression.move", "ProgressionItem", itemId, { to: target });
    done();
    return { ok: true, message: `Séance déplacée en position ${target}.` };
  });
}

export async function addProgressionDependency(courseId: string, itemId: string, prerequisiteId: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (itemId === prerequisiteId) return fail("Une séance ne peut pas dépendre d’elle-même.");
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const items = await tx.progressionItem.findMany({
      where: { courseId, organizationId: ctx.organizationId },
      select: { id: true, title: true, position: true, prerequisites: { select: { prerequisiteId: true } } },
    });
    if (!items.some((i) => i.id === itemId) || !items.some((i) => i.id === prerequisiteId)) return fail("Séance introuvable.");
    const deps = items.flatMap((i) => i.prerequisites.map((p) => ({ itemId: i.id, prerequisiteId: p.prerequisiteId })));
    const cycle = findCycle([...deps, { itemId, prerequisiteId }]);
    if (cycle) {
      const title = (id: string) => `« ${items.find((i) => i.id === id)?.title ?? id} »`;
      return fail(`Dépendance circulaire refusée : ${cycle.map(title).join(" dépend de ")}.`);
    }
    await tx.progressionDependency.upsert({
      where: { itemId_prerequisiteId: { itemId, prerequisiteId } },
      update: {},
      create: { organizationId: ctx.organizationId, itemId, prerequisiteId },
    });
    await writeAudit(tx, ctx, "progression.dependency.add", "ProgressionItem", itemId, { prerequisiteId });
    done();
    return { ok: true, message: "Dépendance ajoutée." };
  });
}

export async function removeProgressionDependency(courseId: string, dependencyId: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.edit) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier la progression.");
    const res = await tx.progressionDependency.deleteMany({ where: { id: dependencyId, organizationId: ctx.organizationId, item: { courseId } } });
    if (!res.count) return fail("Dépendance introuvable.");
    await writeAudit(tx, ctx, "progression.dependency.remove", "ProgressionDependency", dependencyId);
    done();
    return { ok: true, message: "Dépendance retirée." };
  });
}

/* ------------------------------------------------------------------ Besoins et souhaits */

export interface RequirementInput {
  sessionKind: string;
  roomType: string;
  equipment: string;
  material: string;
  note: string;
}

const list = (s: string) => str(s).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20);

export async function addCourseRequirement(courseId: string, input: RequirementInput): Promise<ActionResult> {
  const ctx = await getContext();
  const sessionKind = input.sessionKind ? (input.sessionKind as SessionKind) : null;
  const roomType = input.roomType ? (input.roomType as RoomType) : null;
  if (sessionKind && !SESSION_KINDS.includes(sessionKind)) return fail("Type de séance inconnu.", { sessionKind: "Choisissez un type de séance de la liste." });
  if (roomType && !ROOM_TYPES.includes(roomType)) return fail("Type de salle inconnu.", { roomType: "Choisissez un type de salle de la liste." });
  const equipment = list(input.equipment);
  const material = list(input.material);
  if (!roomType && !equipment.length && !material.length) return fail("Renseignez au moins un type de salle, un équipement ou du matériel.");
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.logistics) return fail("Vous ne pouvez pas modifier les besoins logistiques de cette matière.");
    const r = await tx.courseRequirement.create({ data: { organizationId: ctx.organizationId, courseId, sessionKind, roomType, equipment, material, note: str(input.note) || null } });
    await writeAudit(tx, ctx, "requirement.add", "CourseRequirement", r.id);
    done();
    return { ok: true, message: "Besoin ajouté." };
  });
}

export async function deleteCourseRequirement(courseId: string, id: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.logistics) return fail("Vous ne pouvez pas modifier les besoins logistiques de cette matière.");
    const res = await tx.courseRequirement.deleteMany({ where: { id, courseId, organizationId: ctx.organizationId } });
    if (!res.count) return fail("Besoin introuvable.");
    await writeAudit(tx, ctx, "requirement.delete", "CourseRequirement", id);
    done();
    return { ok: true, message: "Besoin supprimé." };
  });
}

export interface WishInput {
  kind: string;
  weekday: unknown;
  startMinute: unknown;
  endMinute: unknown;
  weight: unknown;
  note: string;
}

export async function addPlacementWish(courseId: string, input: WishInput): Promise<ActionResult> {
  const ctx = await getContext();
  const errors: Record<string, string> = {};
  const kind = input.kind as WishKind;
  if (!WISH_KINDS.includes(kind)) errors.kind = "Choisissez le type de souhait.";
  const weekday = num(input.weekday);
  if (weekday != null && (!Number.isInteger(weekday) || weekday < 1 || weekday > 5)) errors.weekday = "Choisissez un jour de la semaine.";
  const start = num(input.startMinute);
  const end = num(input.endMinute);
  if ((start == null) !== (end == null)) errors.endMinute = "Renseignez l’heure de début et l’heure de fin, ou aucune des deux.";
  else if (start != null && end != null && end <= start) errors.endMinute = "L’heure de fin doit être postérieure à l’heure de début.";
  const weight = num(input.weight) ?? 3;
  if (!Number.isInteger(weight) || weight < 1 || weight > 10) errors.weight = "Le poids est un entier de 1 (faible) à 10 (fort).";
  const note = str(input.note);
  if (note.length < 10) errors.note = "Justifiez le souhait en quelques mots (au moins 10 caractères).";
  if ((kind === "JOUR_PREFERE" || kind === "JOUR_A_EVITER") && weekday == null) errors.weekday = "Choisissez le jour concerné.";
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.logistics) return fail("Vous ne pouvez pas modifier les souhaits de placement de cette matière.");
    const w = await tx.placementWish.create({
      data: { organizationId: ctx.organizationId, courseId, userId: ctx.userId, kind, weekday, startMinute: start, endMinute: end, weight, note },
    });
    await writeAudit(tx, ctx, "wish.add", "PlacementWish", w.id);
    done();
    return { ok: true, message: "Souhait de placement ajouté. Il sera instruit comme une contrainte s’il réduit les possibilités." };
  });
}

export async function deletePlacementWish(courseId: string, id: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.logistics) return fail("Vous ne pouvez pas modifier les souhaits de placement de cette matière.");
    const res = await tx.placementWish.deleteMany({ where: { id, courseId, organizationId: ctx.organizationId } });
    if (!res.count) return fail("Souhait introuvable.");
    await writeAudit(tx, ctx, "wish.delete", "PlacementWish", id);
    done();
    return { ok: true, message: "Souhait supprimé." };
  });
}

/* ------------------------------------------------------------------ Verrouillage d'un semestre */

/** Verrouille toutes les matières d'un semestre, ou aucune : la liste des bloquants est citée matière par matière (PRE-CA-05). */
export async function lockPerimeter(periodId: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.lock(ctx.dbRole)) return fail("Seul le responsable de l’emploi du temps peut verrouiller un semestre.");
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const data = await loadMaquette(tx, ctx);
    const rows = data.rows.filter((r) => r.periodId === periodId && r.level !== "HORS_SERVICE");
    if (!rows.length) return fail("Aucune matière à verrouiller dans ce semestre.");
    const blocked: string[] = [];
    for (const r of rows) {
      const reasons: string[] = [];
      if (r.level === "BROUILLON" || r.level === "A_VALIDER") reasons.push(`fiche non validée (${COURSE_LEVEL_LABEL[r.level]})`);
      for (const i of r.issues) if (i.severity === "error" || i.code === "NO_PROGRESSION" || i.code === "NO_COEFFICIENT") reasons.push(i.message);
      if (reasons.length) blocked.push(`${r.code} – ${r.title} : ${reasons.join(" ")}`);
    }
    if (blocked.length) {
      return fail(`Verrouillage refusé, ${blocked.length} matière${blocked.length > 1 ? "s" : ""} à corriger. ${blocked.slice(0, 5).join(" | ")}${blocked.length > 5 ? " | …" : ""}`);
    }
    const toLock = rows.filter((r) => r.level === "VALIDEE");
    const now = new Date();
    await tx.course.updateMany({ where: { id: { in: toLock.map((r) => r.id) }, organizationId: ctx.organizationId, status: "VALIDEE" }, data: { status: "VERROUILLEE", lockedAt: now, lockedById: ctx.userId } });
    await writeAudit(tx, ctx, "course.lock-perimeter", "Period", periodId, { courses: toLock.length });
    const leads = await tx.courseStaff.findMany({ where: { courseId: { in: toLock.map((r) => r.id) }, lead: true, organizationId: ctx.organizationId }, select: { teacherId: true } });
    await notify(tx, ctx, leads.map((l) => l.teacherId), "SYSTEME", "Périmètre verrouillé avant la génération de l’emploi du temps", "/previsionnel");
    done();
    return { ok: true, message: `${toLock.length} matière${toLock.length > 1 ? "s verrouillées" : " verrouillée"}. Le semestre est prêt pour la génération.` };
  });
}

/* ------------------------------------------------------------------ Paramètres : HETD et circuit */

export async function saveHetdSettings(input: { CM: unknown; TD: unknown; TP: unknown; PTUT: unknown; tolerance: unknown }): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.settings(ctx.dbRole)) return fail("Seul le chef de département peut modifier les coefficients d’équivalence TD.");
  const v = validateCoefficients({ CM: num(input.CM), TD: num(input.TD), TP: num(input.TP), PTUT: num(input.PTUT) });
  if (!v.ok) return fail(v.errors.join(" "));
  const tolerance = num(input.tolerance) ?? 0;
  if (tolerance < 0 || tolerance > 100) return fail("La tolérance est un nombre d’HETD compris entre 0 et 100.", { tolerance: "Indiquez une valeur entre 0 et 100." });
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const id = await saveSetting(tx, ctx, ctx.scopeId, SETTING_HETD, { coefficients: v.value, tolerance });
    await writeAudit(tx, ctx, "settings.hetd.update", "OrganizationSetting", id, { ...v.value, tolerance });
    done();
    return { ok: true, message: "Coefficients enregistrés. Les services sont recalculés." };
  });
}

export async function saveCircuitSettings(input: CircuitSettings): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.settings(ctx.dbRole)) return fail("Seul le chef de département peut modifier le circuit d’instruction et ses seuils.");
  const s: CircuitSettings = {
    circuit: input.circuit === "RESPONSABLE_SEUL" ? "RESPONSABLE_SEUL" : "RESPONSABLE_PUIS_CHEF",
    seuilHeures: num(input.seuilHeures) ?? NaN,
    seuilPourcent: num(input.seuilPourcent) ?? 0,
    seuilJoursEntiers: num(input.seuilJoursEntiers) ?? 0,
    delaiResponsableJours: num(input.delaiResponsableJours) ?? NaN,
    delaiChefJours: num(input.delaiChefJours) ?? NaN,
  };
  const errors = Number.isNaN(s.seuilHeures) || Number.isNaN(s.delaiResponsableJours) || Number.isNaN(s.delaiChefJours) ? ["Renseignez tous les nombres demandés."] : validateCircuitSettings(s);
  if (errors.length) return fail(errors.join(" "));
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const id = await saveSetting(tx, ctx, ctx.scopeId, SETTING_CIRCUIT, { ...s });
    await writeAudit(tx, ctx, "settings.circuit.update", "OrganizationSetting", id, { ...s });
    done();
    return { ok: true, message: "Paramètres du circuit enregistrés." };
  });
}

/* ------------------------------------------------------------------ Évaluations d'une matière (écran 7) */

export interface EvaluationInput {
  title: string;
  kind: string;
  /** Date visée, au format AAAA-MM-JJ, ou vide. */
  date: string;
  weight: unknown;
  maxScore: unknown;
  /** Groupe évalué ; vide = toute la promotion du parcours. */
  groupId: string;
}

function validateEvaluation(i: EvaluationInput, period: { startsOn: string; endsOn: string }, groupIds: Set<string>):
  | { ok: true; value: { title: string; kind: EvaluationKind; date: Date | null; weight: number; maxScore: number; groupId: string | null } }
  | ReturnType<typeof fail> {
  const errors: Record<string, string> = {};
  const title = str(i.title);
  if (title.length < 3 || title.length > 150) errors.title = "L’intitulé comporte de 3 à 150 caractères.";
  const kind = i.kind as EvaluationKind;
  if (!EVAL_KINDS.includes(kind)) errors.kind = "Choisissez la forme de l’évaluation.";
  const date = str(i.date);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = "Indiquez une date valide.";
  else if (date && (date < period.startsOn || date > period.endsOn)) errors.date = "La date doit se situer dans le semestre de la matière.";
  const weight = num(i.weight) ?? 1;
  if (!(weight > 0) || weight > 100) errors.weight = "Le poids est un nombre strictement positif.";
  const maxScore = num(i.maxScore) ?? 20;
  if (!(maxScore > 0) || maxScore > 100) errors.maxScore = "Le barème est un nombre strictement positif.";
  const groupId = str(i.groupId);
  if (groupId && !groupIds.has(groupId)) errors.groupId = "Ce groupe n’appartient pas au parcours de la matière.";
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);
  return { ok: true, value: { title, kind, date: date ? new Date(`${date}T00:00:00.000Z`) : null, weight, maxScore, groupId: groupId || null } };
}

export async function createEvaluation(courseId: string, input: EvaluationInput): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.evaluate) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier les évaluations de cette matière.");
    const v = validateEvaluation(input, d.period, new Set(d.groups.map((g) => g.id)));
    if (!v.ok) return v;
    const course = await tx.course.findFirst({ where: { id: courseId, organizationId: ctx.organizationId }, select: { periodId: true } });
    if (!course) return fail("Matière introuvable.");
    const e = await tx.evaluation.create({ data: { organizationId: ctx.organizationId, courseId, periodId: course.periodId, ...v.value } });
    await writeAudit(tx, ctx, "evaluation.create", "Evaluation", e.id, { courseId });
    done();
    return { ok: true, message: "Évaluation ajoutée. La saisie des notes se fait dans la scolarité." };
  });
}

export async function updateEvaluation(courseId: string, evaluationId: string, input: EvaluationInput): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.evaluate) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier les évaluations de cette matière.");
    const current = d.evaluations.find((e) => e.id === evaluationId);
    if (!current) return fail("Évaluation introuvable.");
    const v = validateEvaluation(input, d.period, new Set(d.groups.map((g) => g.id)));
    if (!v.ok) return v;
    // Des notes existent : le barème ne change plus, sinon les notes saisies perdraient leur sens.
    if (current.gradeCount > 0 && v.value.maxScore !== current.maxScore) return fail("Des notes sont déjà saisies : le barème ne peut plus changer.", { maxScore: "Le barème est figé tant que des notes existent." });
    await tx.evaluation.updateMany({ where: { id: evaluationId, courseId, organizationId: ctx.organizationId }, data: v.value });
    await writeAudit(tx, ctx, "evaluation.update", "Evaluation", evaluationId, { courseId });
    done();
    return { ok: true, message: "Évaluation modifiée." };
  });
}

export async function deleteEvaluation(courseId: string, evaluationId: string): Promise<ActionResult> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await loadCourseDetail(tx, ctx, courseId);
    if (!d) return fail("Matière introuvable.");
    if (!d.perms.evaluate) return fail(d.perms.reason ?? "Vous ne pouvez pas modifier les évaluations de cette matière.");
    const current = d.evaluations.find((e) => e.id === evaluationId);
    if (!current) return fail("Évaluation introuvable.");
    if (current.gradeCount > 0) return fail(`Cette évaluation porte ${current.gradeCount} note${current.gradeCount > 1 ? "s" : ""} : elle ne peut pas être supprimée.`);
    await tx.evaluation.deleteMany({ where: { id: evaluationId, courseId, organizationId: ctx.organizationId } });
    await writeAudit(tx, ctx, "evaluation.delete", "Evaluation", evaluationId, { courseId });
    done();
    return { ok: true, message: "Évaluation supprimée." };
  });
}

/* ------------------------------------------------------------------ Décharges de service (écran 8) */

const REDUCTION_KINDS: ReductionKind[] = ["RESPONSABILITE_PEDAGOGIQUE", "RECHERCHE", "MANDAT", "PROJET", "AUTRE"];

export interface ReductionInput {
  kind: string;
  label: string;
  hours: unknown;
}

/** Le chef ajuste les décharges des enseignants rattachés à son département. */
async function reductionContext(tx: Parameters<Parameters<typeof inTenant>[1]>[0], ctx: Awaited<ReturnType<typeof getContext>>, teacherId: string) {
  const scope = await loadScope(tx, ctx);
  if (!scope.year) return null;
  const profile = await tx.teacherProfile.findFirst({ where: { organizationId: ctx.organizationId, userId: teacherId }, select: { homeDepartmentId: true } });
  if (!profile) return null;
  // Un enseignant rattaché à deux départements : chaque chef ne modifie que ce qui relève de son département.
  const inScope = profile.homeDepartmentId ? scope.departmentIds.includes(profile.homeDepartmentId) : false;
  return inScope ? { yearId: scope.year.id } : null;
}

export async function addServiceReduction(teacherId: string, input: ReductionInput): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.adjustReductions(ctx.dbRole)) return fail("Seul le chef de département ajuste les décharges de service.");
  const errors: Record<string, string> = {};
  const kind = input.kind as ReductionKind;
  if (!REDUCTION_KINDS.includes(kind)) errors.kind = "Choisissez le motif de la décharge.";
  const label = str(input.label);
  if (label.length < 3 || label.length > 150) errors.label = "L’intitulé comporte de 3 à 150 caractères.";
  const hours = num(input.hours);
  if (hours == null || !(hours > 0) || hours > 500) errors.hours = "Indiquez un nombre d’HETD strictement positif.";
  if (Object.keys(errors).length) return fail("Certains champs sont invalides.", errors);
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const c = await reductionContext(tx, ctx, teacherId);
    if (!c) return fail("Cet enseignant n’est pas rattaché à votre département : vous ne pouvez pas modifier ses décharges.");
    const r = await tx.serviceReduction.create({ data: { organizationId: ctx.organizationId, teacherId, academicYearId: c.yearId, kind, label, hours: hours! } });
    await writeAudit(tx, ctx, "service.reduction.add", "ServiceReduction", r.id, { teacherId, hours: hours! });
    await notify(tx, ctx, [teacherId], "SYSTEME", `Décharge ajoutée à votre service : ${label}`, `/previsionnel/services/${teacherId}`);
    done();
    return { ok: true, message: "Décharge ajoutée. Le service est recalculé." };
  });
}

export async function deleteServiceReduction(teacherId: string, reductionId: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!can.adjustReductions(ctx.dbRole)) return fail("Seul le chef de département ajuste les décharges de service.");
  return inTenant(ctx, async (tx): Promise<ActionResult> => {
    const c = await reductionContext(tx, ctx, teacherId);
    if (!c) return fail("Cet enseignant n’est pas rattaché à votre département : vous ne pouvez pas modifier ses décharges.");
    const res = await tx.serviceReduction.deleteMany({ where: { id: reductionId, teacherId, academicYearId: c.yearId, organizationId: ctx.organizationId } });
    if (!res.count) return fail("Décharge introuvable.");
    await writeAudit(tx, ctx, "service.reduction.delete", "ServiceReduction", reductionId, { teacherId });
    done();
    return { ok: true, message: "Décharge retirée. Le service est recalculé." };
  });
}
