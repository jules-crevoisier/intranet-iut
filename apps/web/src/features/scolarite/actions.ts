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
  ecrireRegles,
  etudiantsEvaluation,
  lireRegles,
  lireVerrouJury,
  peutGererMatiere,
} from "./data";
import { dateParis, rattrapageRecevable } from "./examens";
import * as droits from "./permissions";
import { evaluerQuorum } from "./quorum";
import { normaliserRegles, texteVersCodesJury, texteVersMotifs, type ReglesScolarite } from "./regles";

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

/* ================================================================== Justificatifs (modèle Justification) */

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
    const absences = await tx.absence.findMany({ where: { organizationId: ctx.organizationId, studentId, id: { in: absenceIds } } });
    if (absences.length !== absenceIds.length) return ko("Une absence sélectionnée n’existe pas ou n’est pas la vôtre.");
    const deja = absences.filter((a) => a.status === "JUSTIFIEE" || a.status === "EN_ATTENTE");
    if (deja.length) return ko("Une absence sélectionnée est déjà justifiée ou en cours de traitement.", { absenceIds: "Retirez les absences déjà traitées." });
    const maintenant = new Date();
    const tardif = absences.some((a) => depotEnRetard(a.endsAt, regles.absences.delaiDepotJours, maintenant));
    if (tardif && !regles.absences.depotTardifAccepte)
      return ko(`Le délai de dépôt de ${regles.absences.delaiDepotJours} jours est dépassé.`, { absenceIds: "Délai dépassé pour au moins une absence." });
    if (tardif && !commentaire) return ko("Dépôt tardif : expliquez le retard dans le commentaire.", { commentaire: "Obligatoire pour un dépôt tardif." });

    const id = randomUUID();
    await tx.justification.create({
      data: {
        id,
        organizationId: ctx.organizationId,
        studentId,
        status: "EN_ATTENTE",
        reasonCode: motif.id,
        reasonLabel: motif.label,
        category: motif.category,
        comment: commentaire || null,
        late: tardif,
        ...(nom ? { documentKey: cleStockage(ctx.organizationId, id, nom), documentName: nom, documentMime: type, documentSize: taille } : {}),
      },
    });
    // Un justificatif peut couvrir plusieurs absences : le lien est porté par chaque absence.
    await tx.absence.updateMany({ where: { organizationId: ctx.organizationId, id: { in: absenceIds } }, data: { status: "EN_ATTENTE", justificationId: id } });
    // Le motif n'est pas écrit au journal : il peut révéler une donnée de santé.
    await auditer(tx, ctx, "justificatif.deposer", "Justification", id, { absences: absences.length, pieceJointe: !!nom, tardif });
    revalidatePath("/scolarite/absences");
    revalidatePath("/scolarite/justificatifs");
    return ok(`Justificatif envoyé. Numéro de suivi : ${id.slice(0, 8).toUpperCase()}.`);
  });
}

export async function completerJustificatif(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estEtudiant(ctx.dbRole)) return refus();
  const justificationId = texte(fd, "justificationId");
  const nom = texte(fd, "pieceNom");
  const taille = Number(texte(fd, "pieceTaille") || 0);
  const type = texte(fd, "pieceType");
  const e = nom ? erreurPiece(nom, taille, type) : "Joignez la pièce complémentaire.";
  if (e) return ko(e, { piece: e });
  return inTenant(ctx, async (tx) => {
    const j = await tx.justification.findFirst({ where: { id: justificationId, organizationId: ctx.organizationId, studentId: ctx.userId, status: "COMPLEMENT_DEMANDE" } });
    if (!j) return ko("Aucune pièce complémentaire n’est attendue pour ce justificatif.");
    await tx.justification.update({
      where: { id: j.id },
      data: {
        status: "EN_ATTENTE",
        complementRequest: null,
        documentKey: cleStockage(ctx.organizationId, j.id, nom),
        documentName: nom,
        documentMime: type,
        documentSize: taille,
        documentDeletedAt: null,
      },
    });
    await auditer(tx, ctx, "justificatif.completer", "Justification", j.id);
    revalidatePath("/scolarite/absences");
    revalidatePath("/scolarite/justificatifs");
    return ok("Pièce complémentaire envoyée.");
  });
}

/** Décision sur un ou plusieurs justificatifs (la décision en série est réservée à ceux sans pièce). */
export async function instruireJustificatif(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutInstruireJustificatif(ctx.dbRole)) return refus();
  const ids = liste(fd, "dossierIds");
  const decision = texte(fd, "decision");
  const motifGenerique = texte(fd, "motifGenerique");
  const complement = texte(fd, "complement");
  if (!ids.length) return ko("Sélectionnez au moins un justificatif.");
  if (!["ACCEPTEE", "REFUSEE", "COMPLEMENT"].includes(decision)) return ko("Décision inconnue.");
  if (decision === "REFUSEE" && !MOTIFS_DECISION.includes(motifGenerique))
    return ko("Choisissez le motif de refus.", { motifGenerique: "Obligatoire pour un refus." });
  if (decision === "COMPLEMENT" && !complement) return ko("Indiquez la pièce attendue.", { complement: "Obligatoire." });
  if (complement.length > 300) return ko("300 caractères au plus.", { complement: "Trop long." });

  return inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const maintenant = new Date();
    let traites = 0;
    let notesMajorees = 0;
    for (const id of ids) {
      const j = await tx.justification.findFirst({
        where: { id, organizationId: ctx.organizationId, status: { in: ["EN_ATTENTE", "COMPLEMENT_DEMANDE"] } },
        include: { absences: { select: { id: true, startsAt: true, endsAt: true } } },
      });
      if (!j) continue;
      if (ids.length > 1 && j.documentKey) continue; // décision en série : jamais sur un justificatif avec pièce
      if (decision === "COMPLEMENT") {
        await tx.justification.update({ where: { id }, data: { status: "COMPLEMENT_DEMANDE", complementRequest: complement } });
      } else {
        const acceptee = decision === "ACCEPTEE";
        await tx.justification.update({
          where: { id },
          data: {
            status: acceptee ? "ACCEPTEE" : "REFUSEE",
            decidedById: ctx.userId,
            decidedAt: maintenant,
            decisionNote: acceptee ? "Justificatif recevable" : motifGenerique,
            complementRequest: null,
            // La pièce est supprimée à l'échéance de conservation (tâche planifiée ou bouton de purge).
            documentDeleteAt: j.documentKey ? new Date(maintenant.getTime() + regles.absences.conservationPieceJours * 86_400_000) : null,
          },
        });
        await tx.absence.updateMany({
          where: { organizationId: ctx.organizationId, justificationId: id },
          data: { status: acceptee ? "JUSTIFIEE" : "NON_JUSTIFIEE" },
        });
        if (acceptee) {
          // Une évaluation manquée un jour d'absence justifiée passe de « Absent » à « Absence justifiée ».
          for (const jour of new Set(j.absences.map((a) => a.startsAt.toISOString().slice(0, 10)))) {
            const r = await tx.grade.updateMany({
              where: { organizationId: ctx.organizationId, studentId: j.studentId, status: "ABSENT", evaluation: { date: new Date(`${jour}T00:00:00Z`) } },
              data: { status: "ABSENT_JUSTIFIE" },
            });
            notesMajorees += r.count;
          }
        }
      }
      await notifier(
        tx,
        ctx,
        [j.studentId],
        "ABSENCE",
        decision === "COMPLEMENT" ? "Pièce complémentaire demandée" : "Justificatif traité",
        decision === "ACCEPTEE"
          ? "Votre justificatif a été accepté."
          : decision === "REFUSEE"
            ? "Votre justificatif a été refusé."
            : "Le secrétariat attend une pièce complémentaire.",
        "/scolarite/absences",
      );
      await auditer(tx, ctx, `justificatif.${decision.toLowerCase()}`, "Justification", id, {
        motif: decision === "REFUSEE" ? motifGenerique : undefined,
        absences: j.absences.length,
      });
      traites++;
    }
    revalidatePath("/scolarite/justificatifs");
    revalidatePath("/scolarite/absences");
    if (notesMajorees) revalidatePath("/scolarite/notes");
    return traites
      ? ok(`${traites} justificatif${traites > 1 ? "s" : ""} traité${traites > 1 ? "s" : ""}.${notesMajorees ? ` ${notesMajorees} note${notesMajorees > 1 ? "s" : ""} « Absent » passée${notesMajorees > 1 ? "s" : ""} en « Absence justifiée ».` : ""}`)
      : ko("Aucun justificatif à traiter (déjà décidés, ou avec pièce dans une décision en série).");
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
export async function consulterPiece(justificationId: string): Promise<PieceConsultee> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const j = await tx.justification.findFirst({ where: { id: String(justificationId), organizationId: ctx.organizationId } });
    if (!j) return { ok: false, message: "Justificatif introuvable." };
    const autorise = droits.peutVoirPiece(ctx.dbRole) || (droits.estEtudiant(ctx.dbRole) && j.studentId === ctx.userId);
    if (!autorise) return { ok: false, message: "Accès refusé : seuls l’étudiant concerné et le secrétariat voient la pièce." };
    if (j.documentDeletedAt) return { ok: false, message: "Pièce supprimée ; la décision est conservée." };
    if (!j.documentKey) return { ok: false, message: "Aucune pièce n’a été jointe à ce justificatif." };
    await auditer(tx, ctx, "justificatif.piece.consulter", "Justification", j.id);
    return {
      ok: true,
      message: "Pièce ouverte.",
      piece: { nom: j.documentName ?? "Pièce", taille: j.documentSize ?? 0, type: j.documentMime ?? "", cle: j.documentKey },
      motif: j.reasonLabel ?? "",
      commentaire: j.comment ?? "",
    };
  });
}

export async function supprimerPiece(justificationId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const j = await tx.justification.findFirst({ where: { id: String(justificationId), organizationId: ctx.organizationId } });
    if (!j || !j.documentKey) return ko("Cette pièce est déjà supprimée.");
    const autorise = droits.peutVoirPiece(ctx.dbRole) || (droits.estEtudiant(ctx.dbRole) && j.studentId === ctx.userId);
    if (!autorise) return refus();
    await retirerPiece(tx, ctx, j.id, "demande");
    revalidatePath("/scolarite/justificatifs");
    revalidatePath("/scolarite/absences");
    return ok("Pièce supprimée. La décision est conservée.");
  });
}

/**
 * Supprime la pièce (stockage simulé), le motif déclaré et le commentaire : il ne reste que la décision
 * et son motif administratif générique.
 */
async function retirerPiece(tx: TenantTx, ctx: ServerContext, justificationId: string, cause: "demande" | "echeance") {
  const j = await tx.justification.findFirstOrThrow({ where: { id: justificationId, organizationId: ctx.organizationId }, select: { decisionNote: true } });
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date());
  await tx.justification.update({
    where: { id: justificationId },
    data: {
      documentKey: null,
      documentName: null,
      documentMime: null,
      documentSize: null,
      documentDeleteAt: null,
      documentDeletedAt: new Date(),
      comment: null,
      reasonCode: null,
      reasonLabel: null,
      category: "AUTRE",
      decisionNote: `${j.decisionNote ? `${j.decisionNote}. ` : ""}Pièce supprimée le ${date}.`,
    },
  });
  await auditer(tx, ctx, "justificatif.piece.supprimer", "Justification", justificationId, { cause });
}

/** Supprime les pièces dont la durée de conservation est échue (à lancer aussi par une tâche planifiée). */
export async function purgerPiecesEchues(): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutVoirPiece(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const echus = await tx.justification.findMany({
      where: {
        organizationId: ctx.organizationId,
        status: { in: ["ACCEPTEE", "REFUSEE"] },
        documentKey: { not: null },
        documentDeleteAt: { lte: new Date() },
      },
      select: { id: true },
    });
    for (const j of echus) await retirerPiece(tx, ctx, j.id, "echeance");
    revalidatePath("/scolarite/justificatifs");
    return ok(
      echus.length
        ? `${echus.length} pièce${echus.length > 1 ? "s" : ""} supprimée${echus.length > 1 ? "s" : ""}.`
        : "Aucune pièce n’a atteint sa durée de conservation.",
    );
  });
}

/* ================================================================== Appel (Absence.kind, SessionAttendance) */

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
    const cloture = await tx.sessionAttendance.findFirst({ where: { organizationId: ctx.organizationId, sessionId } });
    if (!appelModifiable(cloture?.closedAt ?? null, new Date(), secretariat))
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
      let kind: "ABSENCE" | "RETARD" = "ABSENCE";
      let lateMinutes: number | null = null;
      if (l.statut === "RETARD") {
        const e = erreurRetard(Number(l.minutes), dureeSeance);
        if (e) return ko(e);
        lateMinutes = Number(l.minutes);
        fin = new Date(seance.startsAt.getTime() + lateMinutes * 60000);
        kind = "RETARD";
        retards++;
      } else absents++;
      if (ex) await tx.absence.update({ where: { id: ex.id }, data: { startsAt: seance.startsAt, endsAt: fin, kind, lateMinutes } });
      else {
        await tx.absence.create({
          data: { organizationId: ctx.organizationId, studentId: l.studentId, sessionId, startsAt: seance.startsAt, endsAt: fin, kind, lateMinutes },
        });
        nouvelles.push(l.studentId);
      }
    }
    if (cloturer) {
      // La première clôture date l'appel ; une correction ultérieure (secrétariat) ne la déplace pas.
      if (!cloture) await tx.sessionAttendance.create({ data: { organizationId: ctx.organizationId, sessionId, closedAt: new Date(), closedById: ctx.userId } });
      await notifier(tx, ctx, nouvelles, "ABSENCE", "Absence enregistrée", "Une absence a été enregistrée. Vous pouvez déposer un justificatif.", "/scolarite/absences");
      await auditer(tx, ctx, cloture ? "appel.corriger" : "appel.cloturer", "Session", sessionId, { absents, retards, lignes: lignes.length });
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

/** Modifie une évaluation (intitulé, forme, date, barème, coefficient). Le barème est figé dès qu'une note est saisie. */
export async function modifierEvaluation(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  const id = texte(fd, "id");
  const titre = texte(fd, "titre");
  const kind = texte(fd, "kind");
  const date = texte(fd, "date");
  const poids = lireNombre(texte(fd, "poids") || "1");
  const bareme = lireNombre(texte(fd, "bareme") || "20");
  const erreurs: Record<string, string> = {};
  if (!id) return ko("Évaluation introuvable.");
  if (!titre) erreurs.titre = "Donnez un intitulé.";
  if (!KINDS.includes(kind as Kind)) erreurs.kind = "Choisissez la forme de l’évaluation.";
  if (poids === null || poids <= 0) erreurs.poids = "Le coefficient doit être supérieur à 0.";
  if (bareme === null || bareme <= 0) erreurs.bareme = "Le barème doit être supérieur à 0.";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) erreurs.date = "Date invalide.";
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  return inTenant(ctx, async (tx) => {
    const ev = await tx.evaluation.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { _count: { select: { grades: true } } } });
    if (!ev) return ko("Évaluation introuvable.");
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return refus();
    if (ev._count.grades > 0 && bareme !== ev.maxScore) return ko("Le barème ne peut plus changer : des notes sont déjà saisies sur cette évaluation.", { bareme: "Barème figé (notes saisies)." });
    await tx.evaluation.update({ where: { id }, data: { title: titre, kind: kind as Kind, date: date ? new Date(`${date}T00:00:00Z`) : null, weight: poids!, maxScore: bareme! } });
    await auditer(tx, ctx, "evaluation.modifier", "Evaluation", id, { titre, bareme, poids });
    revalidatePath("/scolarite/notes");
    revalidatePath(`/scolarite/notes/${id}`);
    return ok(`Évaluation « ${titre} » mise à jour.`);
  });
}

/** Supprime une évaluation sans note saisie et non publiée. */
export async function supprimerEvaluation(id: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirNotes(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const ev = await tx.evaluation.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { _count: { select: { grades: true, makeUps: true } } } });
    if (!ev) return ko("Évaluation introuvable.");
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    if (!g.ok) return refus();
    if (ev.published) return ko("Cette évaluation est publiée : dépubliez-la avant de la supprimer.");
    if (ev._count.grades > 0) return ko(`Suppression refusée : ${ev._count.grades} note${ev._count.grades > 1 ? "s sont saisies" : " est saisie"} sur cette évaluation.`);
    if (ev._count.makeUps > 0) return ko("Suppression refusée : des demandes de rattrapage y sont liées.");
    await tx.evaluation.delete({ where: { id } });
    await auditer(tx, ctx, "evaluation.supprimer", "Evaluation", id, { titre: ev.title });
    revalidatePath("/scolarite/notes");
    return ok(`Évaluation « ${ev.title} » supprimée.`);
  });
}

const STATUTS_NOTE = ["NOTE", "ABSENT", "ABSENT_JUSTIFIE", "DISPENSE", "DEFAILLANT", "ATTENTE"] as const;

export interface LigneNote {
  studentId: string;
  statut: (typeof STATUTS_NOTE)[number];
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
      if (!STATUTS_NOTE.includes(l.statut)) return ko(`${e.nom} : statut inconnu.`);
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

/* ================================================================== Rattrapages (MakeUpRequest) */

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
    const existante = await tx.makeUpRequest.findFirst({ where: { organizationId: ctx.organizationId, evaluationId, studentId: ctx.userId }, select: { id: true } });
    if (existante) return ko("Une demande existe déjà pour cette évaluation.");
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
    const raison = motif || "Demande de rattrapage";
    if (r.refusAutomatique) {
      await tx.makeUpRequest.create({
        data: { organizationId: ctx.organizationId, evaluationId, studentId: ctx.userId, status: "REFUSE", reason: raison, response: r.message, automatic: true, decidedAt: new Date() },
      });
      await auditer(tx, ctx, "rattrapage.refus_auto", "Evaluation", evaluationId);
      revalidatePath("/scolarite/rattrapages");
      return ko(r.message);
    }
    if (!r.recevable) return ko(r.message);
    await tx.makeUpRequest.create({ data: { organizationId: ctx.organizationId, evaluationId, studentId: ctx.userId, status: "DEMANDE", reason: raison } });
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
    const r = await tx.makeUpRequest.findFirst({ where: { organizationId: ctx.organizationId, evaluationId, studentId } });
    if (!r || r.status !== "DEMANDE") return ko("Aucune demande en attente.");
    await tx.makeUpRequest.update({ where: { id: r.id }, data: { status: decision, response: reponse || null, decidedById: ctx.userId, decidedAt: new Date() } });
    await notifier(tx, ctx, [studentId], "NOTE", "Réponse à votre demande de rattrapage", decision === "ACCEPTE" ? "Votre demande est acceptée." : "Votre demande est refusée.", "/scolarite/rattrapages");
    await auditer(tx, ctx, `rattrapage.${decision.toLowerCase()}`, "Evaluation", evaluationId, { etudiant: studentId });
    revalidatePath("/scolarite/rattrapages");
    return ok(decision === "ACCEPTE" ? "Demande acceptée. Le secrétariat fixe maintenant la date de passation." : "Demande refusée.");
  });
}

/** Le secrétariat fixe la date de passation d'un rattrapage accepté (champ « quand » : AAAA-MM-JJTHH:MM, heure de Paris). */
export async function planifierRattrapage(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutPlanifierRattrapage(ctx.dbRole)) return refus();
  const makeUpId = texte(fd, "makeUpId");
  const quand = dateParis(texte(fd, "quand"));
  if (!quand) return ko("Choisissez la date et l’heure de passation.", { quand: "Obligatoire." });
  return inTenant(ctx, async (tx) => {
    const r = await tx.makeUpRequest.findFirst({ where: { id: makeUpId, organizationId: ctx.organizationId }, include: { evaluation: { select: { title: true } } } });
    if (!r) return ko("Demande introuvable.");
    if (r.status !== "ACCEPTE") return ko("Seul un rattrapage accepté peut être planifié.");
    await tx.makeUpRequest.update({ where: { id: r.id }, data: { scheduledAt: quand } });
    await notifier(tx, ctx, [r.studentId], "NOTE", "Date de rattrapage fixée", `La date de passation du rattrapage de « ${r.evaluation.title} » est fixée. Consultez Rattrapages.`, "/scolarite/rattrapages");
    await auditer(tx, ctx, "rattrapage.planifier", "MakeUpRequest", r.id, { quand: quand.toISOString() });
    revalidatePath("/scolarite/rattrapages");
    return ok("Date de passation enregistrée. L’étudiant est prévenu.");
  });
}

/* ================================================================== Règles (versionnées : OrganizationSetting + SettingRevision) */

export async function enregistrerRegles(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutParametrer(ctx.dbRole)) return refus();
  const n = (k: string) => texte(fd, k).replace(",", ".");
  const { codes, erreurs: errCodes } = texteVersCodesJury(texte(fd, "codesJury"));
  const { motifs, erreurs: errMotifs } = texteVersMotifs(texte(fd, "motifs"));
  const note = texte(fd, "note");
  const erreurs: Record<string, string> = {};
  if (errCodes.length) erreurs.codesJury = errCodes.join(" ");
  if (errMotifs.length) erreurs.motifs = errMotifs.join(" ");
  if (note.length > 300) erreurs.note = "300 caractères au plus.";
  for (const k of ["seuilUE", "seuilSemestre", "planchUE", "bonificationPlafond"]) {
    const v = Number(n(k));
    if (n(k) === "" || !Number.isFinite(v) || v < 0 || v > 20) erreurs[k] = "Valeur entre 0 et 20.";
  }
  for (const k of ["seuilHeures", "delaiDepotJours", "retardEquivalentAbsenceMin", "conservationPieceJours", "quorumJury"]) {
    const v = Number(n(k));
    if (n(k) === "" || !Number.isFinite(v) || v < 0) erreurs[k] = "Valeur positive ou nulle.";
  }
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  const mode = (k: string) => (texte(fd, k) === "connecte" ? "connecte" : "autonome");

  return inTenant(ctx, async (tx) => {
    const actuelle = await lireRegles(tx, ctx.organizationId);
    const prochaine: ReglesScolarite = normaliserRegles(
      {
        seuilUE: Number(n("seuilUE")),
        seuilSemestre: Number(n("seuilSemestre")),
        compensation: { active: texte(fd, "compensation") === "on", planchUE: Number(n("planchUE")) },
        absenceEvaluation: texte(fd, "absenceEvaluation") === "ignorer" ? "ignorer" : "zero",
        bonificationPlafond: Number(n("bonificationPlafond")),
        quorumJury: Number(n("quorumJury")),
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
      },
      actuelle.version,
    );
    // Les résultats déjà calculés restent rattachés à leur version : SettingRevision conserve chaque état des règles.
    const version = await ecrireRegles(tx, ctx, prochaine, note || null);
    await auditer(tx, ctx, "regles.modifier", "OrganizationSetting", "scolarite:regles", { versionPrecedente: actuelle.version, version });
    revalidatePath("/scolarite/regles");
    return ok(`Règles enregistrées : version ${version}.`);
  });
}

/* ================================================================== Validation et jury (JuryDecision, JuryLock) */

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
    const verrou = await lireVerrouJury(tx, ctx.organizationId, periodId, programId);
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
        code: def.code,
        juryDate: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`),
        comment: motif || null,
        decidedById: ctx.userId,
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
  periodId = String(periodId);
  programId = String(programId);
  return inTenant(ctx, async (tx) => {
    if (await lireVerrouJury(tx, ctx.organizationId, periodId, programId)) return ok("Déjà verrouillé.");
    const periode = await tx.period.findFirst({ where: { id: periodId, organizationId: ctx.organizationId }, select: { id: true } });
    const parcours = await tx.program.findFirst({ where: { id: programId, organizationId: ctx.organizationId }, select: { id: true } });
    if (!periode || !parcours) return ko("Semestre ou parcours introuvable.");
    const membres = await tx.juryMember.findMany({ where: { organizationId: ctx.organizationId, periodId, programId }, select: { present: true, isPresident: true } });
    const quorum = evaluerQuorum(membres.map((m) => ({ present: m.present, president: m.isPresident })), (await lireRegles(tx, ctx.organizationId)).quorumJury);
    if (!quorum.atteint) return ko(`${quorum.manque} Convoquez les membres et marquez leur présence avant de verrouiller.`);
    await tx.juryLock.create({ data: { organizationId: ctx.organizationId, periodId, programId, lockedAt: new Date(), lockedById: ctx.userId } });
    await auditer(tx, ctx, "jury.verrouiller", "Period", periodId, { parcours: programId });
    revalidatePath("/scolarite/jury");
    return ok("Procès-verbal verrouillé. Seul le président peut maintenant corriger une décision, avec un motif.");
  });
}

/**
 * Publie les décisions aux étudiants : tout de suite, ou à la date du champ « quand » (AAAA-MM-JJTHH:MM, heure de Paris).
 * Une publication programmée rend les décisions visibles à cette date ; la notification part à la publication immédiate.
 */
export async function publierJury(_prev: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  const periodId = texte(fd, "periodId");
  const programId = texte(fd, "programId");
  const brut = texte(fd, "quand");
  const quand = brut ? dateParis(brut) : null;
  if (brut && !quand) return ko("Date de publication illisible.", { quand: "Date invalide." });
  const programmee = !!quand && quand.getTime() > Date.now() + 60_000;
  return inTenant(ctx, async (tx) => {
    const verrou = await tx.juryLock.findFirst({ where: { organizationId: ctx.organizationId, periodId, programId } });
    if (!verrou) return ko("Verrouillez d’abord le procès-verbal.");
    if (verrou.publishedAt) return ok("Résultats déjà publiés.");
    const concernes = await tx.semesterResult.findMany({
      where: { organizationId: ctx.organizationId, periodId, decisions: { some: {} } },
      select: { studentId: true },
    });
    if (programmee) {
      await tx.juryLock.update({ where: { id: verrou.id }, data: { publishAt: quand } });
      await auditer(tx, ctx, "jury.programmer", "Period", periodId, { parcours: programId, publication: quand!.toISOString(), etudiants: concernes.length });
      revalidatePath("/scolarite/jury");
      revalidatePath("/scolarite/semestre");
      return ok(`Publication programmée : les ${concernes.length} étudiants verront leur décision à partir de la date choisie.`);
    }
    await tx.juryLock.update({ where: { id: verrou.id }, data: { publishAt: new Date(), publishedAt: new Date() } });
    await notifier(tx, ctx, concernes.map((s) => s.studentId), "SYSTEME", "Résultats de jury publiés", "Les résultats du semestre sont disponibles dans Mon semestre.", "/scolarite/semestre");
    await auditer(tx, ctx, "jury.publier", "Period", periodId, { parcours: programId, etudiants: concernes.length });
    revalidatePath("/scolarite/jury");
    revalidatePath("/scolarite/semestre");
    return ok(`Résultats publiés pour ${concernes.length} étudiants.`);
  });
}
