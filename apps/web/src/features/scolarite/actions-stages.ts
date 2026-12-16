"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import { auditer } from "./data";
import * as droits from "./permissions";
import type { ResultatAction } from "./actions";

const STATUTS = ["RECHERCHE", "CONVENTION_SIGNEE", "EN_COURS", "TERMINE", "ANNULE"] as const;
type Statut = (typeof STATUTS)[number];

const ko = (message: string, erreurs?: Record<string, string>): ResultatAction => ({ ok: false, message, erreurs });
const texte = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const jour = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00.000Z`) : null);

/** L'étudiant déclare son stage (entreprise, sujet, dates) ; il démarre à l'état « Recherche ». */
export async function declarerStage(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estEtudiant(ctx.dbRole)) return ko("Action refusée : réservée aux étudiants.");
  const entreprise = texte(fd, "entreprise");
  const sujet = texte(fd, "sujet");
  const debut = texte(fd, "debut");
  const fin = texte(fd, "fin");
  const erreurs: Record<string, string> = {};
  if (entreprise.length < 2 || entreprise.length > 120) erreurs.entreprise = "Entre 2 et 120 caractères.";
  if (sujet.length < 3 || sujet.length > 300) erreurs.sujet = "Entre 3 et 300 caractères.";
  if ((debut && !jour(debut)) || (fin && !jour(fin))) erreurs.debut = "Date invalide.";
  else if (debut && fin && fin < debut) erreurs.fin = "La fin doit suivre le début.";
  if (Object.keys(erreurs).length) return ko("Corrigez les champs signalés.", erreurs);
  return inTenant(ctx, async (tx) => {
    const annee = await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId, current: true }, select: { id: true } });
    if (!annee) return ko("Aucune année universitaire en cours.");
    const s = await tx.internship.create({
      data: { organizationId: ctx.organizationId, studentId: ctx.userId, academicYearId: annee.id, companyName: entreprise, subject: sujet, startsOn: jour(debut), endsOn: jour(fin) },
    });
    await auditer(tx, ctx, "stage.declarer", "Internship", s.id);
    revalidatePath("/scolarite/stages");
    return { ok: true, message: "Stage déclaré. Le secrétariat fera avancer son dossier." };
  });
}

/** Secrétariat et responsables : état du dossier et tuteur pédagogique ; l'étudiant et le tuteur sont notifiés. */
export async function mettreAJourStage(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutGererToutesMatieres(ctx.dbRole) && ctx.dbRole !== "ADMIN") return ko("Action refusée : votre rôle ne permet pas cette opération.");
  const id = texte(fd, "id");
  const statut = texte(fd, "statut") as Statut;
  const tuteur = texte(fd, "tuteur");
  if (!STATUTS.includes(statut)) return ko("État inconnu.", { statut: "Choisissez un état." });
  return inTenant(ctx, async (tx) => {
    const s = await tx.internship.findFirst({ where: { id, organizationId: ctx.organizationId } });
    if (!s) return ko("Stage introuvable.");
    if (tuteur && !(await tx.membership.findFirst({ where: { organizationId: ctx.organizationId, userId: tuteur, role: { in: ["ENSEIGNANT", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"] } }, select: { id: true } })))
      return ko("Ce tuteur n’est pas un enseignant.", { tuteur: "Choisissez un enseignant." });
    await tx.internship.update({ where: { id }, data: { status: statut, tutorId: tuteur || null } });
    const dest = [s.studentId, ...(tuteur ? [tuteur] : [])];
    await tx.notification.createMany({
      data: [...new Set(dest)].map((userId) => ({ organizationId: ctx.organizationId, userId, kind: "SYSTEME" as const, title: "Stage mis à jour", body: `Le dossier de stage chez ${s.companyName} est passé à l’état demandé.`, link: "/scolarite/stages" })),
    });
    await auditer(tx, ctx, "stage.maj", "Internship", id, { statut, tuteur: tuteur || null });
    revalidatePath("/scolarite/stages");
    return { ok: true, message: "Dossier mis à jour." };
  });
}
