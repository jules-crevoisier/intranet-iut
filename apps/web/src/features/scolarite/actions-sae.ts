"use server";

import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import type { ResultatAction } from "./actions";
import { auditer, etudiantsEvaluation, peutGererMatiere } from "./data";
import * as droits from "./permissions";
import { lireGrille, lireModulation, noteEquipe, noteIndividuelle } from "./sae";

const ko = (message: string, erreurs?: Record<string, string>): ResultatAction => ({ ok: false, message, erreurs });
const ok = (message: string): ResultatAction => ({ ok: true, message });
const texte = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const nombre = (v: unknown) => Number(v);
const maj = (id: string) => {
  revalidatePath(`/scolarite/sae/${id}`);
  revalidatePath("/scolarite/sae");
};

/** Évaluation de type SAÉ ou projet, sur laquelle l'utilisateur peut agir comme intervenant. */
async function evaluationGeree(tx: TenantTx, ctx: ServerContext, id: string) {
  if (!droits.peutSaisirNotes(ctx.dbRole)) return { erreur: ko("Action refusée : votre rôle ne permet pas cette opération.") };
  const ev = await tx.evaluation.findFirst({ where: { id, organizationId: ctx.organizationId, kind: { in: ["SAE", "PROJET"] } } });
  if (!ev) return { erreur: ko("SAÉ introuvable.") };
  const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
  if (!g.ok) return { erreur: ko("Vous n’intervenez pas dans cette matière.") };
  return { ev };
}

/** Remplace la grille d'évaluation ; les points déjà saisis sur les critères conservés sont gardés. */
export async function definirGrille(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  const id = texte(fd, "evaluationId");
  const { criteres, erreurs } = lireGrille(texte(fd, "grille"));
  if (erreurs.length) return ko(erreurs.join(" "), { grille: erreurs[0]! });
  if (criteres.length === 0) return ko("Ajoutez au moins un critère.", { grille: "Au moins un critère." });
  return inTenant(ctx, async (tx) => {
    const { ev, erreur } = await evaluationGeree(tx, ctx, id);
    if (erreur) return erreur;
    if (ev.published) return ko("Les notes sont publiées : dépubliez-les avant de modifier la grille.");
    const existants = await tx.gradingCriterion.findMany({ where: { evaluationId: id, organizationId: ctx.organizationId }, orderBy: { position: "asc" } });
    const parLibelle = new Map(existants.map((c) => [c.label.toLowerCase(), c]));
    const gardes = new Set<string>();
    for (const [i, c] of criteres.entries()) {
      const e = parLibelle.get(c.label.toLowerCase());
      if (e) {
        gardes.add(e.id);
        await tx.gradingCriterion.update({ where: { id: e.id }, data: { label: c.label, maxPoints: c.max, position: i } });
      } else {
        await tx.gradingCriterion.create({ data: { organizationId: ctx.organizationId, evaluationId: id, label: c.label, maxPoints: c.max, position: i } });
      }
    }
    const retires = existants.filter((e) => !gardes.has(e.id)).map((e) => e.id);
    if (retires.length) await tx.gradingCriterion.deleteMany({ where: { id: { in: retires } } });
    await auditer(tx, ctx, "sae.grille", "Evaluation", id, { criteres: criteres.length });
    maj(id);
    return ok(`Grille enregistrée : ${criteres.length} critère${criteres.length > 1 ? "s" : ""}, ${criteres.reduce((s, c) => s + c.max, 0)} points.`);
  });
}

export async function creerEquipe(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  const id = texte(fd, "evaluationId");
  const nom = texte(fd, "nom");
  const membres = [...new Set(fd.getAll("membres").filter((v): v is string => typeof v === "string" && v !== ""))];
  const erreurs: Record<string, string> = {};
  if (nom.length < 1 || nom.length > 60) erreurs.nom = "Entre 1 et 60 caractères.";
  if (membres.length === 0) erreurs.membres = "Choisissez au moins un étudiant.";
  if (Object.keys(erreurs).length) return ko("Corrigez les champs signalés.", erreurs);
  return inTenant(ctx, async (tx) => {
    const { ev, erreur } = await evaluationGeree(tx, ctx, id);
    if (erreur) return erreur;
    const concernes = new Set((await etudiantsEvaluation(tx, ctx.organizationId, ev)).map((e) => e.id));
    if (membres.some((m) => !concernes.has(m))) return ko("Un des étudiants choisis n’est pas concerné par cette SAÉ.");
    const deja = await tx.projectTeamMember.findFirst({ where: { evaluationId: id, studentId: { in: membres } }, select: { id: true } });
    if (deja) return ko("Un des étudiants choisis est déjà dans une équipe.");
    if (await tx.projectTeam.findFirst({ where: { evaluationId: id, name: nom }, select: { id: true } })) return ko("Une équipe porte déjà ce nom.", { nom: "Nom déjà utilisé." });
    const eq = await tx.projectTeam.create({
      data: { organizationId: ctx.organizationId, evaluationId: id, name: nom, members: { create: membres.map((studentId) => ({ organizationId: ctx.organizationId, evaluationId: id, studentId })) } },
    });
    await tx.notification.createMany({
      data: membres.map((userId) => ({ organizationId: ctx.organizationId, userId, kind: "NOTE" as const, title: "Équipe constituée", body: `Vous faites partie de l’équipe « ${nom} » pour « ${ev.title} ».`, link: `/scolarite/sae/${id}` })),
    });
    await auditer(tx, ctx, "sae.equipe.creer", "ProjectTeam", eq.id, { membres: membres.length });
    maj(id);
    return ok(`Équipe « ${nom} » créée avec ${membres.length} étudiant${membres.length > 1 ? "s" : ""}.`);
  });
}

export async function supprimerEquipe(equipeId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const eq = await tx.projectTeam.findFirst({ where: { id: equipeId, organizationId: ctx.organizationId } });
    if (!eq) return ko("Équipe introuvable.");
    const { ev, erreur } = await evaluationGeree(tx, ctx, eq.evaluationId);
    if (erreur) return erreur;
    if (ev.published) return ko("Les notes sont publiées : dépubliez-les avant de défaire une équipe.");
    await tx.projectTeam.delete({ where: { id: equipeId } });
    await auditer(tx, ctx, "sae.equipe.supprimer", "ProjectTeam", equipeId, { nom: eq.name });
    maj(eq.evaluationId);
    return ok(`Équipe « ${eq.name} » supprimée.`);
  });
}

/** Points par critère, commentaire et modulation de chaque membre. Champs : points_<critère>, modulation_<étudiant>. */
export async function noterEquipe(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  const equipeId = texte(fd, "equipeId");
  return inTenant(ctx, async (tx) => {
    const eq = await tx.projectTeam.findFirst({ where: { id: equipeId, organizationId: ctx.organizationId }, include: { members: true } });
    if (!eq) return ko("Équipe introuvable.");
    const { ev, erreur } = await evaluationGeree(tx, ctx, eq.evaluationId);
    if (erreur) return erreur;
    if (ev.published) return ko("Les notes sont publiées : dépubliez-les avant de les modifier.");
    const criteres = await tx.gradingCriterion.findMany({ where: { evaluationId: ev.id, organizationId: ctx.organizationId } });
    const erreurs: Record<string, string> = {};
    const points = new Map<string, number>();
    for (const c of criteres) {
      const brut = texte(fd, `points_${c.id}`).replace(",", ".");
      if (brut === "") continue;
      const v = nombre(brut);
      if (!Number.isFinite(v) || v < 0 || v > Number(c.maxPoints)) erreurs[`points_${c.id}`] = `Entre 0 et ${Number(c.maxPoints)}.`;
      else points.set(c.id, v);
    }
    const modulations = new Map<string, number>();
    for (const m of eq.members) {
      const v = lireModulation(texte(fd, `modulation_${m.studentId}`));
      if (v === null) erreurs[`modulation_${m.studentId}`] = "Entre -5 et +5.";
      else modulations.set(m.studentId, v);
    }
    if (Object.keys(erreurs).length) return ko("Corrigez les valeurs signalées.", erreurs);
    for (const c of criteres) {
      const v = points.get(c.id);
      if (v === undefined) await tx.teamCriterionScore.deleteMany({ where: { teamId: eq.id, criterionId: c.id } });
      else
        await tx.teamCriterionScore.upsert({
          where: { teamId_criterionId: { teamId: eq.id, criterionId: c.id } },
          create: { organizationId: ctx.organizationId, teamId: eq.id, criterionId: c.id, points: v },
          update: { points: v },
        });
    }
    for (const m of eq.members) await tx.projectTeamMember.update({ where: { id: m.id }, data: { modulation: modulations.get(m.studentId) ?? 0 } });
    await auditer(tx, ctx, "sae.equipe.noter", "ProjectTeam", eq.id, { notes: points.size });
    maj(ev.id);
    return ok(`Évaluation de l’équipe « ${eq.name} » enregistrée.`);
  });
}

/** Écrit les notes individuelles (note d'équipe + modulation) dans le carnet de notes. Les notes restent à publier. */
export async function calculerNotesSae(evaluationId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const { ev, erreur } = await evaluationGeree(tx, ctx, evaluationId);
    if (erreur) return erreur;
    if (ev.published) return ko("Les notes sont publiées : dépubliez-les avant de les recalculer.");
    const criteres = await tx.gradingCriterion.findMany({ where: { evaluationId, organizationId: ctx.organizationId }, orderBy: { position: "asc" } });
    if (criteres.length === 0) return ko("Définissez d’abord la grille d’évaluation.");
    const equipes = await tx.projectTeam.findMany({ where: { evaluationId, organizationId: ctx.organizationId }, include: { members: true, scores: true } });
    const grille = criteres.map((c) => ({ id: c.id, label: c.label, max: Number(c.maxPoints) }));
    let ecrites = 0;
    const incompletes: string[] = [];
    for (const eq of equipes) {
      const note = noteEquipe(grille, Object.fromEntries(eq.scores.map((s) => [s.criterionId, Number(s.points)])), ev.maxScore);
      if (note === null) {
        incompletes.push(eq.name);
        continue;
      }
      for (const m of eq.members) {
        const valeur = noteIndividuelle(note, Number(m.modulation), ev.maxScore);
        await tx.grade.upsert({
          where: { evaluationId_studentId: { evaluationId, studentId: m.studentId } },
          create: { organizationId: ctx.organizationId, evaluationId, studentId: m.studentId, status: "NOTE", value: valeur },
          update: { status: "NOTE", value: valeur },
        });
        ecrites++;
      }
    }
    await auditer(tx, ctx, "sae.calculer", "Evaluation", evaluationId, { notes: ecrites, equipesIncompletes: incompletes.length });
    maj(evaluationId);
    revalidatePath(`/scolarite/notes/${evaluationId}`);
    if (ecrites === 0) return ko(incompletes.length ? `Aucune note écrite : grille incomplète pour ${incompletes.join(", ")}.` : "Aucune équipe n’est constituée.");
    return ok(`${ecrites} note${ecrites > 1 ? "s" : ""} écrite${ecrites > 1 ? "s" : ""} dans le carnet${incompletes.length ? `. Équipes laissées de côté (grille incomplète) : ${incompletes.join(", ")}` : ""}. Publiez-les depuis la saisie de notes.`);
  });
}

/** Un membre dépose le rendu de son équipe ; la date sert à repérer un retard. */
export async function deposerRendu(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estEtudiant(ctx.dbRole)) return ko("Action refusée : réservée aux étudiants.");
  const equipeId = texte(fd, "equipeId");
  const note = texte(fd, "note").slice(0, 300);
  return inTenant(ctx, async (tx) => {
    const eq = await tx.projectTeam.findFirst({ where: { id: equipeId, organizationId: ctx.organizationId, members: { some: { studentId: ctx.userId } } } });
    if (!eq) return ko("Équipe introuvable.");
    await tx.projectTeam.update({ where: { id: eq.id }, data: { submittedAt: new Date(), submissionNote: note || null } });
    await auditer(tx, ctx, "sae.rendu", "ProjectTeam", eq.id);
    maj(eq.evaluationId);
    return ok("Rendu enregistré.");
  });
}
