"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { appelModifiable, cleStockage, depotEnRetard, erreurPiece, erreurRetard } from "./absences";
import { proposerDecision } from "./calcul";
import { erreurNote, lireNombre } from "./csv";
import {
  auditer,
  calculerPourEtudiant,
  chargerSemestre,
  cleAppel,
  cleDossier,
  cleJury,
  cleRattrapage,
  CLE_REGLES,
  ecrireReglage,
  etudiantsEvaluation,
  lireDossiers,
  lireRegles,
  lireReglage,
  peutGererMatiere,
  supprimerReglage,
  type DossierJustificatif,
} from "./data";
import { rattrapageRecevable } from "./examens";
import { formaterDate } from "./libelles";
import * as droits from "./permissions";
import { normaliserRegles, texteVersCodesJury, type ReglesScolarite } from "./regles";

export interface ResultatAction {
  ok: boolean;
  message: string;
  /** Erreurs par champ (nom du champ -> message). */
  erreurs?: Record<string, string>;
}

const ok = (message: string): ResultatAction => ({ ok: true, message });
const ko = (message: string, erreurs?: Record<string, string>): ResultatAction => ({ ok: false, message, erreurs });

const texte = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
const liste = (fd: FormData, k: string) => fd.getAll(k).filter((v): v is string => typeof v === "string" && v !== "");

function refus(): ResultatAction {
  return ko("Action refusée : votre rôle ne permet pas cette opération.");
}

async function notifier(
  tx: TenantTx,
  ctx: ServerContext,
  userIds: string[],
  kind: "NOTE" | "ABSENCE" | "SYSTEME",
  title: string,
  body: string,
  link: string,
) {
  if (!userIds.length) return;
  await tx.notification.createMany({
    data: [...new Set(userIds)].map((userId) => ({ organizationId: ctx.organizationId, userId, kind, title, body, link })),
  });
}

/* ================================================================== Justificatifs */

const MOTIFS_DECISION = [
  "Justificatif recevable",
  "Justificatif non recevable",
  "Dépôt hors délai",
  "Motif non reconnu",
  "Pièce illisible ou incomplète",
];

export async function deposerJustificatif(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  const secretariat = droits.estSecretariat(ctx.dbRole);
  if (!droits.estEtudiant(ctx.dbRole) && !secretariat) return refus();
  const studentId = secretariat ? texte(fd, "studentId") : ctx.userId;
  if (!studentId) return ko("Indiquez l’étudiant concerné.", { studentId: "Obligatoire." });

  const absenceIds = liste(fd, "absenceIds");
  const motifId = texte(fd, "motifId");
  const commentaire = texte(fd, "commentaire");
  const erreurs: Record<string, string> = {};
  if (!absenceIds.length) erreurs.absenceIds = "Sélectionnez au moins une absence.";
  if (!motifId) erreurs.motifId = "Choisissez un motif.";
  if (commentaire.length > 1000) erreurs.commentaire = "1 000 caractères au plus.";
  if (texte(fd, "declaration") !== "on") erreurs.declaration = "La déclaration sur l’honneur doit être cochée.";
  const nom = texte(fd, "pieceNom");
  const taille = Number(texte(fd, "pieceTaille") || 0);
  const type = texte(fd, "pieceType");
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);

  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const motif = regles.motifsJustificatif.find((m) => m.id === motifId);
    if (!motif) return ko("Motif inconnu.", { motifId: "Motif inconnu." });
    if (motif.pieceRequise && !nom) return ko("Une pièce est requise pour ce motif.", { piece: "Joignez une pièce (PDF, JPEG ou PNG, 5 Mo)." });
    if (nom) {
      const e = erreurPiece(nom, taille, type);
      if (e) return ko(e, { piece: e });
    }
    const absences = await tx.absence.findMany({
      where: { organizationId: ctx.organizationId, studentId, id: { in: absenceIds } },
      include: { justification: { select: { id: true, status: true } } },
    });
    if (absences.length !== absenceIds.length) return ko("Une absence sélectionnée n’existe pas ou n’est pas la vôtre.");
    const deja = absences.filter((a) => a.status === "JUSTIFIEE" || a.status === "EN_ATTENTE");
    if (deja.length) return ko("Une absence sélectionnée est déjà justifiée ou en cours de traitement.", { absenceIds: "Retirez les absences déjà traitées." });
    const maintenant = new Date();
    const tardif = absences.some((a) => depotEnRetard(a.endsAt, regles.absences.delaiDepotJours, maintenant));
    if (tardif && !regles.absences.depotTardifAccepte)
      return ko(`Le délai de dépôt de ${regles.absences.delaiDepotJours} jours est dépassé.`, { absenceIds: "Délai dépassé pour au moins une absence." });
    if (tardif && !commentaire) return ko("Dépôt tardif : expliquez le retard dans le commentaire.", { commentaire: "Obligatoire pour un dépôt tardif." });

    const dossierId = randomUUID();
    const dossier: DossierJustificatif = {
      dossierId,
      studentId,
      absenceIds,
      motifId,
      motifLabel: motif.label,
      commentaire,
      piece: nom ? { cle: cleStockage(ctx.organizationId, dossierId, nom), nom, taille, type } : null,
      depotLe: maintenant.toISOString(),
      tardif,
      etat: "EN_ATTENTE",
      supprimerLe: null,
    };
    for (const a of absences) {
      await tx.justification.upsert({
        where: { absenceId: a.id },
        create: { organizationId: ctx.organizationId, absenceId: a.id, studentId, status: "EN_ATTENTE", documentReceived: !!nom },
        update: { status: "EN_ATTENTE", documentReceived: !!nom, decidedById: null, decidedAt: null, decisionNote: null },
      });
      await tx.absence.update({ where: { id: a.id }, data: { status: "EN_ATTENTE" } });
    }
    await ecrireReglage(tx, ctx.organizationId, cleDossier(dossierId), dossier);
    // Le motif n'est pas écrit au journal : il peut révéler une donnée de santé.
    await auditer(tx, ctx, "justificatif.deposer", "Justificatif", dossierId, { absences: absences.length, pieceJointe: !!nom, tardif });
    revalidatePath("/scolarite/absences");
    revalidatePath("/scolarite/justificatifs");
    return ok(`Justificatif envoyé. Numéro de suivi : ${dossierId.slice(0, 8).toUpperCase()}.`);
  });
}

export async function completerJustificatif(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estEtudiant(ctx.dbRole)) return refus();
  const dossierId = texte(fd, "dossierId");
  const nom = texte(fd, "pieceNom");
  const taille = Number(texte(fd, "pieceTaille") || 0);
  const type = texte(fd, "pieceType");
  const e = nom ? erreurPiece(nom, taille, type) : "Joignez la pièce complémentaire.";
  if (e) return ko(e, { piece: e });
  return inTenant(ctx, async (tx) => {
    const d = (await lireReglage(tx, ctx.organizationId, cleDossier(dossierId))) as DossierJustificatif | null;
    if (!d || d.studentId !== ctx.userId || d.etat !== "COMPLEMENT") return ko("Aucune pièce complémentaire n’est attendue pour ce dossier.");
    const maj: DossierJustificatif = {
      ...d,
      etat: "EN_ATTENTE",
      complementDemande: undefined,
      piece: { cle: cleStockage(ctx.organizationId, d.dossierId, nom), nom, taille, type },
    };
    await ecrireReglage(tx, ctx.organizationId, cleDossier(dossierId), maj);
    await auditer(tx, ctx, "justificatif.completer", "Justificatif", dossierId);
    revalidatePath("/scolarite/absences");
    revalidatePath("/scolarite/justificatifs");
    return ok("Pièce complémentaire envoyée.");
  });
}

/** Décision sur un ou plusieurs dossiers (la décision en série est réservée aux dossiers sans pièce). */
export async function instruireJustificatif(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutInstruireJustificatif(ctx.dbRole)) return refus();
  const ids = liste(fd, "dossierIds");
  const decision = texte(fd, "decision");
  const motifGenerique = texte(fd, "motifGenerique");
  const complement = texte(fd, "complement");
  if (!ids.length) return ko("Sélectionnez au moins un dossier.");
  if (!["ACCEPTEE", "REFUSEE", "COMPLEMENT"].includes(decision)) return ko("Décision inconnue.");
  if (decision === "REFUSEE" && !MOTIFS_DECISION.includes(motifGenerique))
    return ko("Choisissez le motif de refus.", { motifGenerique: "Obligatoire pour un refus." });
  if (decision === "COMPLEMENT" && !complement) return ko("Indiquez la pièce attendue.", { complement: "Obligatoire." });
  if (complement.length > 300) return ko("300 caractères au plus.", { complement: "Trop long." });

  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const maintenant = new Date();
    let traites = 0;
    for (const id of ids) {
      const d = (await lireReglage(tx, ctx.organizationId, cleDossier(id))) as DossierJustificatif | null;
      if (!d || d.etat === "DECIDE") continue;
      if (ids.length > 1 && d.piece) continue; // décision en série : jamais sur un dossier avec pièce
      const note = decision === "ACCEPTEE" ? "Justificatif recevable" : motifGenerique;
      if (decision === "COMPLEMENT") {
        await ecrireReglage(tx, ctx.organizationId, cleDossier(id), { ...d, etat: "COMPLEMENT", complementDemande: complement } satisfies DossierJustificatif);
      } else {
        const supprimerLe = new Date(maintenant.getTime() + regles.absences.conservationPieceJours * 86_400_000).toISOString();
        await ecrireReglage(tx, ctx.organizationId, cleDossier(id), { ...d, etat: "DECIDE", supprimerLe } satisfies DossierJustificatif);
        await tx.justification.updateMany({
          where: { organizationId: ctx.organizationId, absenceId: { in: d.absenceIds } },
          data: { status: decision === "ACCEPTEE" ? "ACCEPTEE" : "REFUSEE", decidedById: ctx.userId, decidedAt: maintenant, decisionNote: note },
        });
        await tx.absence.updateMany({
          where: { organizationId: ctx.organizationId, id: { in: d.absenceIds } },
          data: { status: decision === "ACCEPTEE" ? "JUSTIFIEE" : "NON_JUSTIFIEE" },
        });
      }
      await notifier(
        tx,
        ctx,
        [d.studentId],
        "ABSENCE",
        decision === "COMPLEMENT" ? "Pièce complémentaire demandée" : "Justificatif traité",
        decision === "ACCEPTEE"
          ? "Votre justificatif a été accepté."
          : decision === "REFUSEE"
            ? "Votre justificatif a été refusé."
            : "Le secrétariat attend une pièce complémentaire.",
        "/scolarite/absences",
      );
      await auditer(tx, ctx, `justificatif.${decision.toLowerCase()}`, "Justificatif", id, {
        motif: decision === "REFUSEE" ? motifGenerique : undefined,
      });
      traites++;
    }
    revalidatePath("/scolarite/justificatifs");
    revalidatePath("/scolarite/absences");
    return traites
      ? ok(`${traites} dossier${traites > 1 ? "s" : ""} traité${traites > 1 ? "s" : ""}.`)
      : ko("Aucun dossier à traiter (déjà décidés, ou avec pièce dans une décision en série).");
  });
}

export interface PieceConsultee {
  ok: boolean;
  message: string;
  piece?: { nom: string; taille: number; type: string; cle: string };
  motif?: string;
  commentaire?: string;
}

/** Ouverture de la pièce dans la visionneuse : journalisée, réservée au secrétariat et à l'étudiant concerné. */
export async function consulterPiece(dossierId: string): Promise<PieceConsultee> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const d = (await lireReglage(tx, ctx.organizationId, cleDossier(String(dossierId)))) as DossierJustificatif | null;
    if (!d) return { ok: false, message: "Pièce supprimée ; la décision est conservée." };
    const autorise = droits.peutVoirPiece(ctx.dbRole) || (droits.estEtudiant(ctx.dbRole) && d.studentId === ctx.userId);
    if (!autorise) return { ok: false, message: "Accès refusé : seuls l’étudiant concerné et le secrétariat voient la pièce." };
    if (!d.piece) return { ok: false, message: "Aucune pièce n’a été jointe à ce dossier." };
    await auditer(tx, ctx, "justificatif.piece.consulter", "Justificatif", d.dossierId);
    return { ok: true, message: "Pièce ouverte.", piece: d.piece, motif: d.motifLabel, commentaire: d.commentaire };
  });
}

export async function supprimerPiece(dossierId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const d = (await lireReglage(tx, ctx.organizationId, cleDossier(String(dossierId)))) as DossierJustificatif | null;
    if (!d) return ko("Cette pièce est déjà supprimée.");
    const autorise = droits.peutVoirPiece(ctx.dbRole) || (droits.estEtudiant(ctx.dbRole) && d.studentId === ctx.userId);
    if (!autorise) return refus();
    await retirerDossier(tx, ctx, d, "demande");
    revalidatePath("/scolarite/justificatifs");
    revalidatePath("/scolarite/absences");
    return ok("Pièce supprimée. La décision est conservée.");
  });
}

async function retirerDossier(tx: TenantTx, ctx: ServerContext, d: DossierJustificatif, cause: "demande" | "echeance") {
  await supprimerReglage(tx, ctx.organizationId, cleDossier(d.dossierId));
  const just = await tx.justification.findMany({
    where: { organizationId: ctx.organizationId, absenceId: { in: d.absenceIds } },
    select: { id: true, decisionNote: true },
  });
  const date = formaterDate(new Date());
  for (const j of just)
    await tx.justification.update({
      where: { id: j.id },
      data: { decisionNote: `${j.decisionNote ? `${j.decisionNote}. ` : ""}Pièce supprimée le ${date}.` },
    });
  await auditer(tx, ctx, "justificatif.piece.supprimer", "Justificatif", d.dossierId, { cause });
}

/** Supprime les pièces dont la durée de conservation est échue (à lancer aussi par une tâche planifiée). */
export async function purgerPiecesEchues(): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutVoirPiece(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const maintenant = Date.now();
    const dossiers = await lireDossiers(tx, ctx.organizationId);
    const echus = dossiers.filter((d) => d.etat === "DECIDE" && d.supprimerLe && new Date(d.supprimerLe).getTime() <= maintenant);
    for (const d of echus) await retirerDossier(tx, ctx, d, "echeance");
    revalidatePath("/scolarite/justificatifs");
    return ok(
      echus.length
        ? `${echus.length} pièce${echus.length > 1 ? "s" : ""} supprimée${echus.length > 1 ? "s" : ""}.`
        : "Aucune pièce n’a atteint sa durée de conservation.",
    );
  });
}

/* ================================================================== Appel */

export interface LigneAppel {
  studentId: string;
  statut: "PRESENT" | "ABSENT" | "RETARD";
  minutes?: number;
}

export async function enregistrerAppel(args: { sessionId: string; lignes: LigneAppel[]; cloturer: boolean }): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutFaireAppel(ctx.dbRole)) return refus();
  const { sessionId, lignes, cloturer } = args;
  if (typeof sessionId !== "string" || !Array.isArray(lignes) || lignes.length > 500) return ko("Requête invalide.");
  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    if (regles.modes.absences === "connecte") return ko("Les absences sont gérées dans l’outil connecté : la saisie est désactivée ici.");
    const seance = await tx.session.findFirst({
      where: { id: sessionId, organizationId: ctx.organizationId },
      include: { teachers: { select: { teacherId: true } } },
    });
    if (!seance) return ko("Séance introuvable.");
    if (seance.status === "ANNULEE") return ko("Cette séance est annulée : aucun appel possible.");
    const secretariat = droits.peutCorrigerAppelClos(ctx.dbRole);
    if (!secretariat && !seance.teachers.some((t) => t.teacherId === ctx.userId))
      return ko("Vous n’êtes pas affecté à cette séance : l’appel est refusé (sauf remplaçant déclaré).");
    const marqueur = (await lireReglage(tx, ctx.organizationId, cleAppel(sessionId))) as { closLe: string } | null;
    if (!appelModifiable(marqueur ? new Date(marqueur.closLe) : null, new Date(), secretariat))
      return ko("L’appel est clos depuis plus de 48 h : seul le secrétariat peut le corriger.");

    const dureeSeance = Math.round((seance.endsAt.getTime() - seance.startsAt.getTime()) / 60000);
    const ids = lignes.map((l) => String(l.studentId));
    const inscrits = await tx.membership.findMany({
      where: { organizationId: ctx.organizationId, role: "ETUDIANT", userId: { in: ids } },
      select: { userId: true },
    });
    const valides = new Set(inscrits.map((m) => m.userId));
    const existantes = await tx.absence.findMany({ where: { organizationId: ctx.organizationId, sessionId, studentId: { in: ids } } });
    const parEtudiant = new Map(existantes.map((a) => [a.studentId, a]));
    const nouvelles: string[] = [];
    let absents = 0;
    let retards = 0;

    for (const l of lignes) {
      if (!valides.has(l.studentId)) return ko("Une ligne désigne un étudiant inconnu.");
      const ex = parEtudiant.get(l.studentId);
      if (l.statut === "PRESENT") {
        if (ex && ex.status === "NON_JUSTIFIEE") await tx.absence.delete({ where: { id: ex.id } });
        continue;
      }
      let fin = seance.endsAt;
      if (l.statut === "RETARD") {
        const e = erreurRetard(Number(l.minutes), dureeSeance);
        if (e) return ko(e);
        fin = new Date(seance.startsAt.getTime() + Number(l.minutes) * 60000);
        retards++;
      } else absents++;
      if (ex) await tx.absence.update({ where: { id: ex.id }, data: { startsAt: seance.startsAt, endsAt: fin } });
      else {
        await tx.absence.create({
          data: { organizationId: ctx.organizationId, studentId: l.studentId, sessionId, startsAt: seance.startsAt, endsAt: fin },
        });
        nouvelles.push(l.studentId);
      }
    }
    if (cloturer) {
      await ecrireReglage(tx, ctx.organizationId, cleAppel(sessionId), { closLe: marqueur?.closLe ?? new Date().toISOString(), parId: ctx.userId });
      await notifier(tx, ctx, nouvelles, "ABSENCE", "Absence enregistrée", "Une absence a été enregistrée. Vous pouvez déposer un justificatif.", "/scolarite/absences");
      await auditer(tx, ctx, marqueur ? "appel.corriger" : "appel.cloturer", "Session", sessionId, { absents, retards, lignes: lignes.length });
    } else await auditer(tx, ctx, "appel.enregistrer", "Session", sessionId, { absents, retards });
    revalidatePath("/scolarite/appel");
    revalidatePath(`/scolarite/appel/${sessionId}`);
    revalidatePath("/scolarite/absences");
    return ok(
      cloturer
        ? `Appel clos : ${absents} absent${absents > 1 ? "s" : ""}, ${retards} retard${retards > 1 ? "s" : ""}.`
        : "Appel enregistré (non clos).",
    );
  });
}

/* ================================================================== Évaluations et notes */

const KINDS = ["DS", "CONTROLE_CONTINU", "TP_NOTE", "ORAL", "PROJET", "SAE", "AUTRE"] as const;
type Kind = (typeof KINDS)[number];

export async function creerEvaluation(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  const courseId = texte(fd, "courseId");
  const titre = texte(fd, "titre");
  const kind = texte(fd, "kind");
  const date = texte(fd, "date");
  const poids = lireNombre(texte(fd, "poids") || "1");
  const bareme = lireNombre(texte(fd, "bareme") || "20");
  const erreurs: Record<string, string> = {};
  if (!courseId) erreurs.courseId = "Choisissez la matière.";
  if (!titre) erreurs.titre = "Donnez un intitulé.";
  if (!KINDS.includes(kind as Kind)) erreurs.kind = "Choisissez la forme de l’évaluation.";
  if (poids === null || poids <= 0) erreurs.poids = "Le coefficient doit être supérieur à 0.";
  if (bareme === null || bareme <= 0) erreurs.bareme = "Le barème doit être supérieur à 0.";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) erreurs.date = "Date invalide.";
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  return inTenant(ctx, async (tx) => {
    const g = await peutGererMatiere(tx, ctx, courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return refus();
    const cours = await tx.course.findFirst({ where: { id: courseId, organizationId: ctx.organizationId }, select: { periodId: true } });
    if (!cours) return ko("Matière introuvable.");
    const ev = await tx.evaluation.create({
      data: {
        organizationId: ctx.organizationId,
        courseId,
        periodId: cours.periodId,
        title: titre,
        kind: kind as Kind,
        date: date ? new Date(`${date}T00:00:00Z`) : null,
        weight: poids!,
        maxScore: bareme!,
      },
    });
    await auditer(tx, ctx, "evaluation.creer", "Evaluation", ev.id, { titre, bareme, poids });
    revalidatePath("/scolarite/notes");
    return ok(`Évaluation « ${titre} » créée.`);
  });
}

export interface LigneNote {
  studentId: string;
  statut: "NOTE" | "ABSENT" | "DISPENSE" | "DEFAILLANT" | "ATTENTE";
  valeur: string;
  commentaire: string;
}

export async function enregistrerNotes(args: { evaluationId: string; lignes: LigneNote[]; motif?: string }): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  const { evaluationId, lignes } = args;
  const motif = (args.motif ?? "").trim();
  if (typeof evaluationId !== "string" || !Array.isArray(lignes) || lignes.length > 500) return ko("Requête invalide.");
  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    if (regles.modes.notes === "connecte") return ko("Les notes sont gérées dans l’outil connecté : la saisie est désactivée ici.");
    const ev = await tx.evaluation.findFirst({ where: { id: evaluationId, organizationId: ctx.organizationId } });
    if (!ev) return ko("Évaluation introuvable.");
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return ko("Vous n’intervenez pas dans cette matière : la saisie est refusée.");
    const etudiants = new Map((await etudiantsEvaluation(tx, ctx.organizationId, ev)).map((e) => [e.id, e]));
    const existantes = new Map(
      (await tx.grade.findMany({ where: { organizationId: ctx.organizationId, evaluationId } })).map((n) => [n.studentId, n]),
    );

    const changements: { l: LigneNote; avant: string; apres: string; valeur: number | null }[] = [];
    for (const l of lignes) {
      const e = etudiants.get(l.studentId);
      if (!e) return ko("Une ligne désigne un étudiant qui n’est pas concerné par cette évaluation.");
      const err = erreurNote(l.statut, String(l.valeur ?? ""), ev.maxScore);
      if (err) return ko(`${e.nom} : ${err}`);
      const valeur = l.statut === "NOTE" ? lireNombre(String(l.valeur)) : null;
      const ex = existantes.get(l.studentId);
      const avant = ex ? (ex.status === "NOTE" ? String(Number(ex.value)) : ex.status) : "ATTENTE";
      const apres = l.statut === "NOTE" ? String(valeur) : l.statut;
      const commentaire = String(l.commentaire ?? "").trim().slice(0, 500);
      if (avant === apres && (ex?.comment ?? "") === commentaire) continue;
      if (e.demissionnaire && l.statut !== "ATTENTE") return ko(`${e.nom} a démissionné : la saisie d’une note est refusée.`);
      changements.push({ l: { ...l, commentaire }, avant, apres, valeur });
    }
    if (!changements.length) return ok("Aucune modification à enregistrer.");
    if (ev.published && !motif)
      return ko("Les notes sont publiées : un motif de correction est obligatoire.", { motif: "Obligatoire après publication." });

    for (const c of changements) {
      const { l } = c;
      if (l.statut === "ATTENTE") await tx.grade.deleteMany({ where: { organizationId: ctx.organizationId, evaluationId, studentId: l.studentId } });
      else
        await tx.grade.upsert({
          where: { evaluationId_studentId: { evaluationId, studentId: l.studentId } },
          create: { organizationId: ctx.organizationId, evaluationId, studentId: l.studentId, status: l.statut, value: c.valeur, comment: l.commentaire || null },
          update: { status: l.statut, value: c.valeur, comment: l.commentaire || null },
        });
      await auditer(tx, ctx, "grade.modifier", "Grade", `${evaluationId}:${l.studentId}`, {
        avant: c.avant,
        apres: c.apres,
        motif: motif || undefined,
        publiee: ev.published,
      });
    }
    if (ev.published)
      await notifier(
        tx,
        ctx,
        changements.map((c) => c.l.studentId),
        "NOTE",
        "Note corrigée après publication",
        `Une note de « ${ev.title} » a été corrigée. Consultez Mes notes.`,
        "/scolarite/notes",
      );
    revalidatePath(`/scolarite/notes/${evaluationId}`);
    revalidatePath("/scolarite/notes");
    return ok(`${changements.length} ligne${changements.length > 1 ? "s" : ""} enregistrée${changements.length > 1 ? "s" : ""}.`);
  });
}

export async function publierEvaluation(evaluationId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return changerPublication(ctx, String(evaluationId), true, "");
}

export async function depublierEvaluation(evaluationId: string, motif: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return changerPublication(ctx, String(evaluationId), false, String(motif ?? "").trim());
}

async function changerPublication(ctx: ServerContext, evaluationId: string, publier: boolean, motif: string): Promise<ResultatAction> {
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  if (!publier && !motif) return ko("Un motif est obligatoire pour dépublier.");
  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    if (regles.modes.notes === "connecte") return ko("Les notes sont gérées dans l’outil connecté.");
    const ev = await tx.evaluation.findFirst({ where: { id: evaluationId, organizationId: ctx.organizationId } });
    if (!ev) return ko("Évaluation introuvable.");
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return refus();
    if (!droits.peutPublierNotes(ctx.dbRole) && !g.delegue)
      return ko("La publication est réservée au responsable de la matière, aux responsables et au secrétariat.");
    if (ev.published === publier) return ok(publier ? "Déjà publiée." : "Déjà dépubliée.");
    const etudiants = (await etudiantsEvaluation(tx, ctx.organizationId, ev)).filter((e) => !e.demissionnaire);
    if (publier) {
      const notes = await tx.grade.findMany({ where: { organizationId: ctx.organizationId, evaluationId }, select: { studentId: true } });
      const avec = new Set(notes.map((n) => n.studentId));
      const manquants = etudiants.filter((e) => !avec.has(e.id));
      if (manquants.length)
        return ko(
          `Publication impossible : ${manquants.length} étudiant${manquants.length > 1 ? "s" : ""} sans note ni statut (${manquants
            .slice(0, 3)
            .map((m) => m.nom)
            .join(", ")}${manquants.length > 3 ? "…" : ""}).`,
        );
    }
    await tx.evaluation.update({ where: { id: ev.id }, data: { published: publier } });
    if (publier)
      await notifier(tx, ctx, etudiants.map((e) => e.id), "NOTE", "Nouvelles notes disponibles", `Les notes de « ${ev.title} » sont publiées. Consultez Mes notes.`, "/scolarite/notes");
    await auditer(tx, ctx, publier ? "evaluation.publier" : "evaluation.depublier", "Evaluation", ev.id, {
      motif: motif || undefined,
      etudiants: etudiants.length,
    });
    revalidatePath(`/scolarite/notes/${ev.id}`);
    revalidatePath("/scolarite/notes");
    return ok(publier ? "Notes publiées. Les étudiants sont notifiés (sans la note dans le message)." : "Notes dépubliées.");
  });
}

/* ================================================================== Rattrapages */

export interface Rattrapage {
  evaluationId: string;
  studentId: string;
  etat: "DEMANDE" | "ACCEPTE" | "REFUSE";
  motif: string;
  reponse?: string;
  automatique?: boolean;
  creeLe: string;
}

export async function demanderRattrapage(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estEtudiant(ctx.dbRole)) return refus();
  const evaluationId = texte(fd, "evaluationId");
  const motif = texte(fd, "motif");
  if (!evaluationId) return ko("Choisissez l’évaluation.", { evaluationId: "Obligatoire." });
  if (motif.length > 500) return ko("500 caractères au plus.", { motif: "Trop long." });
  return inTenant(ctx, async (tx) => {
    const ev = await tx.evaluation.findFirst({ where: { id: evaluationId, organizationId: ctx.organizationId } });
    if (!ev) return ko("Évaluation introuvable.");
    if (await lireReglage(tx, ctx.organizationId, cleRattrapage(evaluationId, ctx.userId))) return ko("Une demande existe déjà pour cette évaluation.");
    const note = await tx.grade.findUnique({ where: { evaluationId_studentId: { evaluationId, studentId: ctx.userId } } });
    let justifiee = false;
    if (ev.date) {
      const debut = ev.date;
      const fin = new Date(debut.getTime() + 86_400_000);
      justifiee = !!(await tx.absence.findFirst({
        where: { organizationId: ctx.organizationId, studentId: ctx.userId, status: "JUSTIFIEE", startsAt: { lt: fin }, endsAt: { gte: debut } },
        select: { id: true },
      }));
    }
    const r = rattrapageRecevable({ statutNote: note?.status ?? null, absenceJustifiee: justifiee });
    const base: Rattrapage = { evaluationId, studentId: ctx.userId, etat: "DEMANDE", motif, creeLe: new Date().toISOString() };
    if (r.refusAutomatique) {
      await ecrireReglage(tx, ctx.organizationId, cleRattrapage(evaluationId, ctx.userId), { ...base, etat: "REFUSE", automatique: true, reponse: r.message } satisfies Rattrapage);
      await auditer(tx, ctx, "rattrapage.refus_auto", "Evaluation", evaluationId);
      revalidatePath("/scolarite/rattrapages");
      return ko(r.message);
    }
    if (!r.recevable) return ko(r.message);
    await ecrireReglage(tx, ctx.organizationId, cleRattrapage(evaluationId, ctx.userId), base);
    const staff = await tx.courseStaff.findMany({ where: { organizationId: ctx.organizationId, courseId: ev.courseId }, select: { teacherId: true } });
    await notifier(tx, ctx, staff.map((s) => s.teacherId), "NOTE", "Demande de rattrapage", `Une demande de rattrapage concerne « ${ev.title} ».`, "/scolarite/rattrapages");
    await auditer(tx, ctx, "rattrapage.demander", "Evaluation", evaluationId);
    revalidatePath("/scolarite/rattrapages");
    return ok("Demande envoyée à l’enseignant.");
  });
}

export async function repondreRattrapage(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  const evaluationId = texte(fd, "evaluationId");
  const studentId = texte(fd, "studentId");
  const decision = texte(fd, "decision");
  const reponse = texte(fd, "reponse");
  if (decision !== "ACCEPTE" && decision !== "REFUSE") return ko("Décision inconnue.");
  if (decision === "REFUSE" && !reponse) return ko("Un motif de refus est obligatoire.", { reponse: "Obligatoire pour un refus." });
  return inTenant(ctx, async (tx) => {
    const ev = await tx.evaluation.findFirst({ where: { id: evaluationId, organizationId: ctx.organizationId } });
    if (!ev) return ko("Évaluation introuvable.");
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return refus();
    const r = (await lireReglage(tx, ctx.organizationId, cleRattrapage(evaluationId, studentId))) as Rattrapage | null;
    if (!r || r.etat !== "DEMANDE") return ko("Aucune demande en attente.");
    await ecrireReglage(tx, ctx.organizationId, cleRattrapage(evaluationId, studentId), { ...r, etat: decision, reponse });
    await notifier(tx, ctx, [studentId], "NOTE", "Réponse à votre demande de rattrapage", decision === "ACCEPTE" ? "Votre demande est acceptée." : "Votre demande est refusée.", "/scolarite/rattrapages");
    await auditer(tx, ctx, `rattrapage.${decision.toLowerCase()}`, "Evaluation", evaluationId, { etudiant: studentId });
    revalidatePath("/scolarite/rattrapages");
    return ok(decision === "ACCEPTE" ? "Demande acceptée. Planifiez la date avec le secrétariat." : "Demande refusée.");
  });
}

/* ================================================================== Règles */

export async function enregistrerRegles(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutParametrer(ctx.dbRole)) return refus();
  const n = (k: string) => texte(fd, k).replace(",", ".");
  const { codes, erreurs: errCodes } = texteVersCodesJury(texte(fd, "codesJury"));
  const motifs = texte(fd, "motifs")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [id = "", label = "", piece = ""] = l.split("|").map((p) => p.trim());
      return { id, label, pieceRequise: !piece.toLowerCase().startsWith("sans") };
    });
  const erreurs: Record<string, string> = {};
  if (errCodes.length) erreurs.codesJury = errCodes.join(" ");
  if (!motifs.length || motifs.some((m) => !/^[a-z0-9-]{1,30}$/.test(m.id) || !m.label))
    erreurs.motifs = "Une ligne par motif : identifiant (minuscules, chiffres, tirets) | libellé | pièce ou sans pièce.";
  for (const k of ["seuilUE", "seuilSemestre", "planchUE", "bonificationPlafond"]) {
    const v = Number(n(k));
    if (n(k) === "" || !Number.isFinite(v) || v < 0 || v > 20) erreurs[k] = "Valeur entre 0 et 20.";
  }
  for (const k of ["seuilHeures", "delaiDepotJours", "retardEquivalentAbsenceMin", "conservationPieceJours"]) {
    const v = Number(n(k));
    if (n(k) === "" || !Number.isFinite(v) || v < 0) erreurs[k] = "Valeur positive ou nulle.";
  }
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  const mode = (k: string) => (texte(fd, k) === "connecte" ? "connecte" : "autonome");

  return inTenant(ctx, async (tx) => {
    const actuelle = await lireRegles(tx, ctx.organizationId);
    const prochaine: ReglesScolarite = normaliserRegles({
      version: actuelle.version + 1,
      seuilUE: Number(n("seuilUE")),
      seuilSemestre: Number(n("seuilSemestre")),
      compensation: { active: texte(fd, "compensation") === "on", planchUE: Number(n("planchUE")) },
      absenceEvaluation: texte(fd, "absenceEvaluation") === "ignorer" ? "ignorer" : "zero",
      bonificationPlafond: Number(n("bonificationPlafond")),
      absences: {
        seuilHeures: Number(n("seuilHeures")),
        delaiDepotJours: Number(n("delaiDepotJours")),
        retardEquivalentAbsenceMin: Number(n("retardEquivalentAbsenceMin")),
        conservationPieceJours: Number(n("conservationPieceJours")),
        depotTardifAccepte: texte(fd, "depotTardifAccepte") === "on",
      },
      motifsJustificatif: motifs,
      codesJury: codes,
      modes: { absences: mode("modeAbsences"), notes: mode("modeNotes"), validation: mode("modeValidation") },
    });
    // Les résultats déjà calculés restent rattachés à l'ancienne version, conservée à part.
    await ecrireReglage(tx, ctx.organizationId, `${CLE_REGLES}:v${actuelle.version}`, actuelle);
    await ecrireReglage(tx, ctx.organizationId, CLE_REGLES, prochaine);
    await auditer(tx, ctx, "regles.modifier", "Regles", CLE_REGLES, { versionPrecedente: actuelle.version, version: prochaine.version });
    revalidatePath("/scolarite/regles");
    return ok(`Règles enregistrées : version ${prochaine.version}.`);
  });
}

/* ================================================================== Validation et jury */

async function calculer(tx: TenantTx, ctx: ServerContext, periodId: string, programId: string, etudiantIds?: string[]) {
  const regles = await lireRegles(tx, ctx.organizationId);
  const donnees = await chargerSemestre(tx, ctx, periodId, programId, { etudiantIds, publieesSeulement: false });
  return { regles, donnees };
}

export async function recalculerSemestre(periodId: string, programId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  periodId = String(periodId);
  programId = String(programId);
  return inTenant(ctx, async (tx) => {
    const { regles, donnees } = await calculer(tx, ctx, periodId, programId);
    if (regles.modes.validation === "connecte") return ko("La validation est gérée dans l’outil connecté : le calcul est en lecture seule.");
    if (!donnees.ues.length) return ko("Aucune UE n’est définie pour ce semestre.");
    for (const e of donnees.etudiants) {
      const r = calculerPourEtudiant(donnees, e.id, regles);
      const sr = await tx.semesterResult.upsert({
        where: { studentId_periodId: { studentId: e.id, periodId } },
        create: { organizationId: ctx.organizationId, studentId: e.id, periodId, average: r.moyenne, ectsEarned: r.ectsAcquis },
        update: { average: r.moyenne, ectsEarned: r.ectsAcquis },
      });
      for (const u of r.ues) {
        const validated = u.statut === "VALIDEE" || u.statut === "COMPENSEE";
        await tx.ueResult.upsert({
          where: { semesterResultId_teachingUnitId: { semesterResultId: sr.id, teachingUnitId: u.ueId } },
          create: { organizationId: ctx.organizationId, semesterResultId: sr.id, teachingUnitId: u.ueId, average: u.moyenne, validated },
          update: { average: u.moyenne, validated },
        });
      }
    }
    await auditer(tx, ctx, "semestre.recalculer", "Period", periodId, { etudiants: donnees.etudiants.length, versionRegles: regles.version });
    revalidatePath("/scolarite/semestre");
    revalidatePath("/scolarite/jury");
    return ok(`Calcul enregistré pour ${donnees.etudiants.length} étudiants (règles version ${regles.version}).`);
  });
}

export interface VerrouJury {
  verrouilleLe: string;
  parId: string;
  publieLe?: string;
}

export async function enregistrerDecisionJury(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  const periodId = texte(fd, "periodId");
  const programId = texte(fd, "programId");
  const studentId = texte(fd, "studentId");
  const code = texte(fd, "code").toUpperCase();
  const motif = texte(fd, "motif");
  if (!periodId || !programId || !studentId || !code) return ko("Choisissez une décision.", { code: "Obligatoire." });
  if (motif.length > 500) return ko("500 caractères au plus.", { motif: "Trop long." });
  return inTenant(ctx, async (tx) => {
    const { regles, donnees } = await calculer(tx, ctx, periodId, programId, [studentId]);
    if (regles.modes.validation === "connecte") return ko("La validation est gérée dans l’outil connecté.");
    if (!donnees.etudiants.length) return ko("Cet étudiant n’est pas inscrit à ce semestre.");
    const def = regles.codesJury.find((c) => c.code === code);
    if (!def) return ko("Ce code de décision n’existe pas dans les règles.", { code: "Code inconnu." });
    const verrou = (await lireReglage(tx, ctx.organizationId, cleJury(periodId, programId))) as VerrouJury | null;
    if (verrou && !droits.estPresidentJury(ctx.dbRole))
      return ko("Le procès-verbal est verrouillé : seul le président du jury peut corriger une décision.");
    const r = calculerPourEtudiant(donnees, studentId, regles);
    const prop = proposerDecision(r);
    const horsRegle = prop.code !== code;
    if ((def.motifRequis || horsRegle || verrou) && !motif)
      return ko(
        verrou
          ? "Une correction après verrouillage exige un motif."
          : "Cette décision s’écarte de la proposition automatique : un motif est obligatoire.",
        { motif: "Obligatoire." },
      );
    const sr = await tx.semesterResult.upsert({
      where: { studentId_periodId: { studentId, periodId } },
      create: { organizationId: ctx.organizationId, studentId, periodId, average: r.moyenne, ectsEarned: r.ectsAcquis },
      update: { average: r.moyenne, ectsEarned: r.ectsAcquis },
    });
    const d = await tx.juryDecision.create({
      data: {
        organizationId: ctx.organizationId,
        semesterResultId: sr.id,
        outcome: def.outcome,
        juryDate: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`),
        comment: `[${def.code}]${motif ? ` ${motif}` : ""}`,
      },
    });
    await auditer(tx, ctx, verrou ? "jury.corriger" : "jury.decider", "JuryDecision", d.id, {
      etudiant: studentId,
      code,
      propose: prop.code,
      horsRegle,
      motif: motif || undefined,
      versionRegles: regles.version,
    });
    revalidatePath("/scolarite/jury");
    return ok(`Décision ${def.code} (${def.label}) enregistrée.`);
  });
}

export async function verrouillerJury(periodId: string, programId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const k = cleJury(String(periodId), String(programId));
    if (await lireReglage(tx, ctx.organizationId, k)) return ok("Déjà verrouillé.");
    await ecrireReglage(tx, ctx.organizationId, k, { verrouilleLe: new Date().toISOString(), parId: ctx.userId } satisfies VerrouJury);
    await auditer(tx, ctx, "jury.verrouiller", "Period", String(periodId), { parcours: String(programId) });
    revalidatePath("/scolarite/jury");
    return ok("Procès-verbal verrouillé. Seul le président peut maintenant corriger une décision, avec un motif.");
  });
}

export async function publierJury(periodId: string, programId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  periodId = String(periodId);
  return inTenant(ctx, async (tx) => {
    const k = cleJury(periodId, String(programId));
    const v = (await lireReglage(tx, ctx.organizationId, k)) as VerrouJury | null;
    if (!v) return ko("Verrouillez d’abord le procès-verbal.");
    if (v.publieLe) return ok("Résultats déjà publiés.");
    await ecrireReglage(tx, ctx.organizationId, k, { ...v, publieLe: new Date().toISOString() });
    const concernes = await tx.semesterResult.findMany({
      where: { organizationId: ctx.organizationId, periodId, decisions: { some: {} } },
      select: { studentId: true },
    });
    await notifier(tx, ctx, concernes.map((s) => s.studentId), "SYSTEME", "Résultats de jury publiés", "Les résultats du semestre sont disponibles dans Mon semestre.", "/scolarite/semestre");
    await auditer(tx, ctx, "jury.publier", "Period", periodId, { parcours: String(programId), etudiants: concernes.length });
    revalidatePath("/scolarite/jury");
    revalidatePath("/scolarite/semestre");
    return ok(`Résultats publiés pour ${concernes.length} étudiants.`);
  });
}
