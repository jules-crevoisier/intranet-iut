import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { compteurs, dateLimiteDepot, depotEnRetard, dureeHeures, dureeMinutes, minutesAbsence, type LigneCompteur } from "./absences";
import {
  calculerPourEtudiant,
  chargerSemestre,
  departementsVisibles,
  etudiantsEvaluation,
  lireVerrouJury,
  nomComplet,
  type OptionSemestre,
} from "./data";
import { aTiersTemps, amenagementsValides, detecterConflits, dureeMajoree, majorationTemps, type Amenagement } from "./examens";
import { proposerDecision, type ResultatUE, type StatutSemestre } from "./calcul";
import { LIBELLE_AMENAGEMENT, LIBELLE_CATEGORIE_JUSTIFICATIF, formaterDate, formaterDateHeure, formaterHeure } from "./libelles";
import type { ReglesScolarite } from "./regles";

/* ------------------------------------------------------------------ Absences d'un étudiant */

export type StatutAbsenceAffiche = "NON_JUSTIFIEE" | "DEPOSE" | "COMPLEMENT" | "JUSTIFIEE" | "REFUSEE";

/** État d'un justificatif tel que l'interface le présente (le statut en base distingue accepté et refusé). */
export type EtatJustificatif = "EN_ATTENTE" | "COMPLEMENT" | "DECIDE";
const etatJustificatif = (s: "EN_ATTENTE" | "COMPLEMENT_DEMANDE" | "ACCEPTEE" | "REFUSEE"): EtatJustificatif =>
  s === "EN_ATTENTE" ? "EN_ATTENTE" : s === "COMPLEMENT_DEMANDE" ? "COMPLEMENT" : "DECIDE";

export interface LigneAbsence {
  id: string;
  date: string;
  horaire: string;
  matiere: string;
  /** Séance concernée (lien vers /cours/seance/<id>). */
  seanceId: string | null;
  type: "ABSENCE" | "RETARD";
  heures: number;
  minutes: number;
  statut: StatutAbsenceAffiche;
  motif: string;
  limite: string | null;
  limiteDepassee: boolean;
  justificationId: string | null;
  complement: string | null;
  aPiece: boolean;
  deposable: boolean;
}

export async function absencesEtudiant(tx: TenantTx, ctx: ServerContext, studentId: string, regles: ReglesScolarite) {
  const maintenant = new Date();
  const absences = await tx.absence.findMany({
    where: { organizationId: ctx.organizationId, studentId },
    include: {
      session: { include: { course: { select: { code: true, title: true } } } },
      justification: { select: { id: true, status: true, complementRequest: true, decisionNote: true, documentKey: true } },
    },
    orderBy: { startsAt: "desc" },
  });

  const lignes: LigneAbsence[] = absences.map((a) => {
    const j = a.justification;
    const limite = dateLimiteDepot(a.endsAt, regles.absences.delaiDepotJours);
    let statut: StatutAbsenceAffiche = "NON_JUSTIFIEE";
    if (a.status === "JUSTIFIEE") statut = "JUSTIFIEE";
    else if (a.status === "EN_ATTENTE") statut = j?.status === "COMPLEMENT_DEMANDE" ? "COMPLEMENT" : "DEPOSE";
    else if (j?.status === "REFUSEE") statut = "REFUSEE";
    const rouverte = statut === "NON_JUSTIFIEE" || statut === "REFUSEE";
    return {
      id: a.id,
      date: formaterDate(a.startsAt),
      horaire: `${formaterHeure(a.startsAt)}–${formaterHeure(a.endsAt)}`,
      matiere: a.session?.course ? `${a.session.course.code} ${a.session.course.title}` : "Séance non précisée",
      seanceId: a.sessionId,
      type: a.kind,
      heures: dureeHeures(a.startsAt, a.endsAt),
      minutes: minutesAbsence(a),
      statut,
      // Seule la décision générique est affichée ; le motif déclaré reste dans le justificatif.
      motif: j?.decisionNote ?? "",
      limite: rouverte ? formaterDate(limite) : null,
      limiteDepassee: rouverte && depotEnRetard(a.endsAt, regles.absences.delaiDepotJours, maintenant),
      justificationId: j?.id ?? null,
      complement: statut === "COMPLEMENT" ? (j?.complementRequest ?? null) : null,
      aPiece: !!j?.documentKey,
      deposable: rouverte,
    };
  });

  const compte = (l: LigneAbsence): LigneCompteur => ({
    statut: l.statut === "JUSTIFIEE" ? "JUSTIFIEE" : l.statut === "DEPOSE" || l.statut === "COMPLEMENT" ? "EN_ATTENTE" : "NON_JUSTIFIEE",
    heures: l.heures,
    type: l.type,
    minutes: l.minutes,
  });
  const total = compteurs(lignes.map(compte), regles.absences.retardEquivalentAbsenceMin);
  const parMatiere = new Map<string, LigneAbsence[]>();
  for (const l of lignes) parMatiere.set(l.matiere, [...(parMatiere.get(l.matiere) ?? []), l]);
  const matieres = [...parMatiere.entries()]
    .map(([matiere, ls]) => ({ id: matiere, matiere, ...compteurs(ls.map(compte), regles.absences.retardEquivalentAbsenceMin), total: ls.length }))
    .sort((a, b) => b.nonJustifiees - a.nonJustifiees);
  return { lignes, total, matieres };
}

/* ------------------------------------------------------------------ Absences d'un groupe (tableau de bord) */

export interface LigneGroupe {
  id: string;
  nom: string;
  nonJustifiees: number;
  enAttente: number;
  justifiees: number;
  nombre: number;
  auDessus: boolean;
}

export async function absencesGroupe(tx: TenantTx, ctx: ServerContext, regles: ReglesScolarite, enseignantSeulement: boolean): Promise<LigneGroupe[]> {
  const depts = await departementsVisibles(tx, ctx);
  const absences = await tx.absence.findMany({
    where: {
      organizationId: ctx.organizationId,
      ...(enseignantSeulement ? { session: { teachers: { some: { teacherId: ctx.userId } } } } : {}),
      ...(!enseignantSeulement && depts
        ? { student: { enrollments: { some: { organizationId: ctx.organizationId, program: { departmentId: { in: depts } } } } } }
        : {}),
    },
    include: { student: { select: { firstName: true, lastName: true } } },
  });
  const parEtudiant = new Map<string, { nom: string; lignes: LigneCompteur[] }>();
  for (const a of absences) {
    const e = parEtudiant.get(a.studentId) ?? { nom: nomComplet(a.student), lignes: [] };
    e.lignes.push({ statut: a.status, heures: dureeHeures(a.startsAt, a.endsAt), type: a.kind, minutes: minutesAbsence(a) });
    parEtudiant.set(a.studentId, e);
  }
  return [...parEtudiant.entries()]
    .map(([id, e]) => {
      const c = compteurs(e.lignes, regles.absences.retardEquivalentAbsenceMin);
      return { id, nom: e.nom, ...c, nombre: e.lignes.length, auDessus: regles.absences.seuilHeures > 0 && c.nonJustifiees >= regles.absences.seuilHeures };
    })
    .sort((a, b) => b.nonJustifiees - a.nonJustifiees || a.nom.localeCompare(b.nom, "fr"));
}

/* ------------------------------------------------------------------ File des justificatifs (secrétariat) */

export interface LigneDossier {
  id: string;
  etudiant: string;
  depot: string;
  depotTri: string;
  motif: string;
  categorie: string;
  commentaire: string;
  absences: { id: string; texte: string; seanceId: string | null }[];
  aPiece: boolean;
  pieceNom: string;
  etat: EtatJustificatif;
  decision: "ACCEPTEE" | "REFUSEE" | null;
  complement: string;
  tardif: boolean;
  echeance: string | null;
  suivi: string;
}

export async function fileJustificatifs(tx: TenantTx, ctx: ServerContext) {
  const justifs = await tx.justification.findMany({
    where: {
      organizationId: ctx.organizationId,
      // À traiter, ou décidés avec une pièce encore conservée (les autres n'ont plus rien à gérer).
      OR: [{ status: { in: ["EN_ATTENTE", "COMPLEMENT_DEMANDE"] } }, { documentKey: { not: null } }],
    },
    include: {
      student: { select: { firstName: true, lastName: true } },
      absences: { include: { session: { include: { course: { select: { code: true } } } } }, orderBy: { startsAt: "asc" } },
    },
    orderBy: { submittedAt: "asc" },
    take: 400,
  });
  const lignes: LigneDossier[] = justifs.map((j) => ({
    id: j.id,
    etudiant: nomComplet(j.student),
    depot: formaterDateHeure(j.submittedAt),
    depotTri: j.submittedAt.toISOString(),
    motif: j.reasonLabel ?? "Motif effacé",
    categorie: LIBELLE_CATEGORIE_JUSTIFICATIF[j.category] ?? j.category,
    commentaire: j.comment ?? "",
    absences: j.absences.map((a) => ({
      id: a.id,
      texte: `${formaterDate(a.startsAt)}, ${formaterHeure(a.startsAt)}–${formaterHeure(a.endsAt)}${a.kind === "RETARD" ? ` (retard de ${minutesAbsence(a)} min)` : ""}${a.session?.course ? ` (${a.session.course.code})` : ""}`,
      seanceId: a.sessionId,
    })),
    aPiece: !!j.documentKey,
    pieceNom: j.documentName ?? "",
    etat: etatJustificatif(j.status),
    decision: j.status === "ACCEPTEE" || j.status === "REFUSEE" ? j.status : null,
    complement: j.complementRequest ?? "",
    tardif: j.late,
    echeance: j.documentDeleteAt ? formaterDate(j.documentDeleteAt) : null,
    suivi: j.id.slice(0, 8).toUpperCase(),
  }));
  return lignes;
}

export interface SuiviJustificatif {
  id: string;
  suivi: string;
  depot: string;
  etat: EtatJustificatif;
  decision: "ACCEPTEE" | "REFUSEE" | null;
  aPiece: boolean;
  pieceNom: string;
  complement: string;
  motif: string;
}

/** Justificatifs d'un étudiant, pour qu'il suive leur traitement et supprime ses propres pièces. */
export async function mesJustificatifs(tx: TenantTx, ctx: ServerContext): Promise<SuiviJustificatif[]> {
  const rows = await tx.justification.findMany({
    where: { organizationId: ctx.organizationId, studentId: ctx.userId },
    orderBy: { submittedAt: "desc" },
    take: 100,
  });
  return rows.map((j) => ({
    id: j.id,
    suivi: j.id.slice(0, 8).toUpperCase(),
    depot: formaterDateHeure(j.submittedAt),
    etat: etatJustificatif(j.status),
    decision: j.status === "ACCEPTEE" || j.status === "REFUSEE" ? j.status : null,
    aPiece: !!j.documentKey,
    pieceNom: j.documentName ?? "",
    complement: j.complementRequest ?? "",
    motif: j.reasonLabel ?? "",
  }));
}

/* ------------------------------------------------------------------ Appel */

export interface SeanceAppel {
  id: string;
  titre: string;
  quand: string;
  groupes: string;
  clos: boolean;
  annulee: boolean;
}

/** Délai après la fin d'une séance au-delà duquel un appel enregistré mais non clos est clos automatiquement. */
export const DELAI_CLOTURE_AUTO_MS = 2 * 3_600_000;

/**
 * Clôture automatique : un appel qui a enregistré des absences mais n'a jamais été clos l'est
 * DELAI_CLOTURE_AUTO_MS après la fin de la séance, et les étudiants absents sont prévenus.
 */
export async function cloturerAppelsTermines(tx: TenantTx, ctx: ServerContext): Promise<number> {
  const limite = new Date(Date.now() - DELAI_CLOTURE_AUTO_MS);
  const seances = await tx.session.findMany({
    where: { organizationId: ctx.organizationId, endsAt: { lt: limite }, status: { not: "ANNULEE" }, attendance: null, absences: { some: {} } },
    select: { id: true, absences: { select: { studentId: true } } },
    take: 50,
  });
  for (const s of seances) {
    await tx.sessionAttendance.create({ data: { organizationId: ctx.organizationId, sessionId: s.id, closedAt: new Date(), closedById: null } });
    const ids = [...new Set(s.absences.map((a) => a.studentId))];
    await tx.notification.createMany({
      data: ids.map((userId) => ({ organizationId: ctx.organizationId, userId, kind: "ABSENCE" as const, title: "Absence enregistrée", body: "Une absence a été enregistrée. Vous pouvez déposer un justificatif.", link: "/scolarite/absences" })),
    });
    await tx.auditLog.create({ data: { organizationId: ctx.organizationId, actorId: null, action: "appel.cloturer-auto", entityType: "Session", entityId: s.id, details: { absents: ids.length } } });
  }
  return seances.length;
}

export async function seancesAppel(tx: TenantTx, ctx: ServerContext, tous: boolean): Promise<SeanceAppel[]> {
  await cloturerAppelsTermines(tx, ctx);
  const depts = tous ? await departementsVisibles(tx, ctx) : null;
  const seances = await tx.session.findMany({
    where: {
      organizationId: ctx.organizationId,
      status: { not: "BROUILLON" },
      startsAt: { lte: new Date(Date.now() + 86_400_000) },
      ...(tous ? (depts ? { departmentId: { in: depts } } : {}) : { teachers: { some: { teacherId: ctx.userId } } }),
      kind: { in: ["CM", "TD", "TP", "PTUT", "EVALUATION", "SAE", "AUTRE"] },
    },
    include: { course: { select: { code: true, title: true } }, groups: { include: { group: { select: { name: true } } } } },
    orderBy: { startsAt: "desc" },
    take: 40,
  });
  const clotures = await tx.sessionAttendance.findMany({
    where: { organizationId: ctx.organizationId, sessionId: { in: seances.map((s) => s.id) } },
    select: { sessionId: true },
  });
  const clos = new Set(clotures.map((c) => c.sessionId));
  return seances.map((s) => ({
    id: s.id,
    titre: `${s.course.code} ${s.course.title} (${s.kind})`,
    quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
    groupes: s.groups.map((g) => g.group.name).join(", ") || "Aucun groupe affecté",
    clos: clos.has(s.id),
    annulee: s.status === "ANNULEE",
  }));
}

export interface AppelAFaire {
  id: string;
  titre: string;
  quand: string;
  groupes: string;
  /** La séance est commencée (ou vient de se terminer) : l'appel est à faire maintenant. */
  enCours: boolean;
}

/** Séance de l'enseignant dont l'appel reste à faire : celle en cours (ou terminée depuis moins de 3 h), sinon la prochaine à venir. */
export async function appelAFaire(tx: TenantTx, ctx: ServerContext): Promise<AppelAFaire | null> {
  const maintenant = new Date();
  const seances = await tx.session.findMany({
    where: {
      organizationId: ctx.organizationId,
      status: { notIn: ["BROUILLON", "ANNULEE"] },
      teachers: { some: { teacherId: ctx.userId } },
      kind: { in: ["CM", "TD", "TP", "PTUT", "EVALUATION", "SAE", "AUTRE"] },
      endsAt: { gte: new Date(maintenant.getTime() - 3 * 3_600_000) },
    },
    include: { course: { select: { code: true, title: true } }, groups: { include: { group: { select: { name: true } } } } },
    orderBy: { startsAt: "asc" },
    take: 12,
  });
  if (!seances.length) return null;
  const clotures = await tx.sessionAttendance.findMany({ where: { organizationId: ctx.organizationId, sessionId: { in: seances.map((x) => x.id) } }, select: { sessionId: true } });
  const clos = new Set(clotures.map((c) => c.sessionId));
  const restantes = seances.filter((x) => !clos.has(x.id));
  const choisie = restantes.find((x) => x.startsAt <= maintenant) ?? restantes[0];
  if (!choisie) return null;
  return {
    id: choisie.id,
    titre: `${choisie.course.code} ${choisie.course.title} (${choisie.kind})`,
    quand: `${choisie.startsAt.toDateString() === maintenant.toDateString() ? "" : `${formaterDate(choisie.startsAt)}, `}${formaterHeure(choisie.startsAt)}–${formaterHeure(choisie.endsAt)}`,
    groupes: choisie.groups.map((g) => g.group.name).join(", ") || "Aucun groupe affecté",
    enCours: choisie.startsAt <= maintenant,
  };
}

export interface EtudiantAppel {
  id: string;
  nom: string;
  numero: string;
  statut: "PRESENT" | "ABSENT" | "RETARD";
  minutes: number;
  justifie: boolean;
  /** Information utile à l'appel (alternance, aménagement horaire, ajout hors liste). */
  note: string;
}

export async function detailAppel(tx: TenantTx, ctx: ServerContext, sessionId: string) {
  const s = await tx.session.findFirst({
    where: { id: sessionId, organizationId: ctx.organizationId },
    include: {
      course: { select: { id: true, code: true, title: true } },
      groups: { include: { group: { select: { id: true, name: true } } } },
      teachers: { select: { teacherId: true } },
      room: { select: { id: true, name: true } },
    },
  });
  if (!s) return null;
  const groupeIds = s.groups.map((g) => g.groupId);
  const inscrits = groupeIds.length
    ? await tx.enrollmentGroup.findMany({
        where: { organizationId: ctx.organizationId, groupId: { in: groupeIds }, enrollment: { status: { not: "DEMISSIONNAIRE" } } },
        include: {
          enrollment: {
            select: {
              studentId: true,
              regime: true,
              accommodations: { select: { kind: true, extraTimeRatio: true, validFrom: true, validUntil: true } },
              student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } },
            },
          },
        },
      })
    : [];
  const absencesSeance = await tx.absence.findMany({ where: { organizationId: ctx.organizationId, sessionId } });
  const parEtudiant = new Map(absencesSeance.map((a) => [a.studentId, a]));
  const dejaVus = new Set<string>();
  const etudiants: EtudiantAppel[] = [];
  const ajouter = (id: string, nom: string, numero: string, info: string) => {
    if (dejaVus.has(id)) return;
    dejaVus.add(id);
    const a = parEtudiant.get(id);
    etudiants.push({
      id,
      nom,
      numero,
      statut: !a ? "PRESENT" : a.kind === "RETARD" ? "RETARD" : "ABSENT",
      minutes: a?.kind === "RETARD" ? (a.lateMinutes ?? minutesAbsence(a)) : 10,
      justifie: a?.status === "JUSTIFIEE",
      note: info,
    });
  };
  for (const i of inscrits) {
    const e = i.enrollment;
    const infos: string[] = [];
    if (e.regime === "ALTERNANCE") infos.push("Alternant : les semaines en entreprise ne comptent pas comme absences IUT.");
    if (amenagementsValides(e.accommodations, s.startsAt).some((a) => a.kind === "AMENAGEMENT_HORAIRE")) infos.push("Aménagement horaire en vigueur.");
    ajouter(e.studentId, nomComplet(e.student), e.student.studentProfile?.studentNumber ?? "", infos.join(" "));
  }
  // Étudiants ajoutés hors liste lors d'un appel précédent.
  const ajoutes = absencesSeance.filter((a) => !dejaVus.has(a.studentId)).map((a) => a.studentId);
  if (ajoutes.length) {
    const us = await tx.user.findMany({
      where: { organizationId: ctx.organizationId, id: { in: ajoutes } },
      select: { id: true, firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } },
    });
    for (const u of us) ajouter(u.id, nomComplet(u), u.studentProfile?.studentNumber ?? "", "Ajouté hors liste du groupe.");
  }
  etudiants.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const cloture = await tx.sessionAttendance.findFirst({ where: { organizationId: ctx.organizationId, sessionId } });
  const closLe = cloture?.closedAt ?? null;
  return {
    id: s.id,
    titre: `${s.course.code} ${s.course.title}`,
    courseId: s.course.id,
    kind: s.kind,
    quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
    salle: s.room?.name ?? null,
    salleId: s.room?.id ?? null,
    groupes: s.groups.map((g) => g.group.name),
    annulee: s.status === "ANNULEE",
    brouillon: s.status === "BROUILLON",
    dureeMin: dureeMinutes(s.startsAt, s.endsAt),
    enseignantIds: s.teachers.map((t) => t.teacherId),
    closLe,
    closLeTexte: closLe ? formaterDateHeure(closLe) : null,
    etudiants,
  };
}

/* ------------------------------------------------------------------ Évaluations */

export interface LigneEvaluation {
  id: string;
  titre: string;
  matiere: string;
  matiereId: string;
  kind: string;
  date: string | null;
  dateTri: string;
  bareme: number;
  poids: number;
  publiee: boolean;
  notes: number;
  effectif: number;
  etat: "SANS_DATE" | "PLANIFIEE" | "PASSEE" | "EN_CORRECTION" | "NOTEE" | "PUBLIEE";
}

export async function listeEvaluations(tx: TenantTx, ctx: ServerContext, mine: boolean): Promise<LigneEvaluation[]> {
  const depts = mine ? null : await departementsVisibles(tx, ctx);
  const evals = await tx.evaluation.findMany({
    where: {
      organizationId: ctx.organizationId,
      course: mine ? { staff: { some: { teacherId: ctx.userId } } } : depts ? { departmentId: { in: depts } } : {},
    },
    include: { course: { select: { code: true, title: true, programId: true } }, period: { select: { academicYearId: true } }, _count: { select: { grades: true } } },
    orderBy: [{ date: "desc" }, { title: "asc" }],
  });
  const maintenant = Date.now();
  const effectifs = new Map<string, number>();
  const cle = (e: (typeof evals)[number]) => (e.groupId ? `g:${e.groupId}` : `p:${e.course.programId}:${e.period.academicYearId}`);
  for (const e of evals) {
    const k = cle(e);
    if (effectifs.has(k)) continue;
    effectifs.set(
      k,
      e.groupId
        ? await tx.enrollmentGroup.count({ where: { organizationId: ctx.organizationId, groupId: e.groupId } })
        : await tx.enrollment.count({
            where: { organizationId: ctx.organizationId, programId: e.course.programId, academicYearId: e.period.academicYearId, status: { not: "DEMISSIONNAIRE" } },
          }),
    );
  }
  return evals.map((e) => {
    const effectif = effectifs.get(cle(e)) ?? 0;
    const notes = e._count.grades;
    let etat: LigneEvaluation["etat"];
    if (e.published) etat = "PUBLIEE";
    else if (notes === 0) etat = !e.date ? "SANS_DATE" : e.date.getTime() > maintenant ? "PLANIFIEE" : "PASSEE";
    else etat = notes >= effectif ? "NOTEE" : "EN_CORRECTION";
    return {
      id: e.id,
      titre: e.title,
      matiere: `${e.course.code} ${e.course.title}`,
      matiereId: e.courseId,
      kind: e.kind,
      date: e.date ? formaterDate(e.date) : null,
      dateTri: e.date?.toISOString() ?? "",
      bareme: e.maxScore,
      poids: e.weight,
      publiee: e.published,
      notes,
      effectif,
      etat,
    };
  });
}

export async function matieresGerables(tx: TenantTx, ctx: ServerContext, mine: boolean) {
  const depts = mine ? null : await departementsVisibles(tx, ctx);
  const cours = await tx.course.findMany({
    where: {
      organizationId: ctx.organizationId,
      ...(mine ? { staff: { some: { teacherId: ctx.userId } } } : depts ? { departmentId: { in: depts } } : {}),
    },
    select: { id: true, code: true, title: true },
    orderBy: { code: "asc" },
  });
  return cours.map((c) => ({ id: c.id, label: `${c.code} ${c.title}` }));
}

export interface HistoriqueLigne {
  id: string;
  quand: string;
  auteur: string;
  action: string;
  detail: string;
}

export async function detailEvaluation(tx: TenantTx, ctx: ServerContext, evaluationId: string) {
  const ev = await tx.evaluation.findFirst({
    where: { id: evaluationId, organizationId: ctx.organizationId },
    include: { course: { select: { code: true, title: true, departmentId: true } }, group: { select: { name: true } } },
  });
  if (!ev) return null;
  const etudiants = await etudiantsEvaluation(tx, ctx.organizationId, ev);
  const notes = await tx.grade.findMany({ where: { organizationId: ctx.organizationId, evaluationId } });
  const parEtudiant = new Map(notes.map((n) => [n.studentId, n]));
  const fenetre = ev.date ? { startsAt: { lt: new Date(ev.date.getTime() + 86_400_000) }, endsAt: { gte: ev.date } } : null;
  const absents = fenetre
    ? await tx.absence.findMany({
        where: { organizationId: ctx.organizationId, studentId: { in: etudiants.map((e) => e.id) }, kind: "ABSENCE", status: { in: ["NON_JUSTIFIEE", "JUSTIFIEE"] }, ...fenetre },
        select: { studentId: true, status: true },
      })
    : [];
  const nonJustifies = new Set(absents.filter((a) => a.status === "NON_JUSTIFIEE").map((a) => a.studentId));
  const justifies = new Set(absents.filter((a) => a.status === "JUSTIFIEE").map((a) => a.studentId));
  const logs = await tx.auditLog.findMany({
    where: {
      organizationId: ctx.organizationId,
      OR: [
        { entityType: "Grade", entityId: { startsWith: `${evaluationId}:` } },
        { entityType: "Evaluation", entityId: evaluationId },
      ],
    },
    include: { actor: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  const noms = new Map(etudiants.map((e) => [e.id, e.nom]));
  const historique: HistoriqueLigne[] = logs.map((l) => {
    const d = (l.details ?? {}) as { avant?: string; apres?: string; motif?: string };
    const cible = l.entityType === "Grade" ? (noms.get((l.entityId ?? "").split(":")[1] ?? "") ?? "Étudiant") : "Évaluation";
    const libelle: Record<string, string> = {
      "grade.modifier": "Note modifiée",
      "evaluation.publier": "Notes publiées",
      "evaluation.depublier": "Notes dépubliées",
      "evaluation.creer": "Évaluation créée",
    };
    return {
      id: l.id,
      quand: formaterDateHeure(l.createdAt),
      auteur: l.actor ? nomComplet(l.actor) : "Système",
      action: `${libelle[l.action] ?? l.action} : ${cible}`,
      detail: [d.avant !== undefined ? `avant ${d.avant}, après ${d.apres}` : "", d.motif ? `motif : ${d.motif}` : ""].filter(Boolean).join(" ; "),
    };
  });
  return {
    id: ev.id,
    titre: ev.title,
    kind: ev.kind,
    courseId: ev.courseId,
    matiere: `${ev.course.code} ${ev.course.title}`,
    groupe: ev.group?.name ?? null,
    date: ev.date ? formaterDate(ev.date) : null,
    bareme: ev.maxScore,
    poids: ev.weight,
    publiee: ev.published,
    lignes: etudiants.map((e) => {
      const n = parEtudiant.get(e.id);
      return {
        studentId: e.id,
        nom: e.nom,
        numero: e.numero,
        tiersTemps: aTiersTemps(e.amenagements, ev.date ?? new Date()),
        demissionnaire: e.demissionnaire,
        absenceNonJustifiee: nonJustifies.has(e.id),
        absenceJustifiee: justifies.has(e.id),
        statut: (n ? n.status : "ATTENTE") as "NOTE" | "ABSENT" | "ABSENT_JUSTIFIE" | "DISPENSE" | "DEFAILLANT" | "ATTENTE",
        valeur: n && n.status === "NOTE" && n.value !== null ? String(Number(n.value)).replace(".", ",") : "",
        commentaire: n?.comment ?? "",
      };
    }),
    historique,
  };
}

/* ------------------------------------------------------------------ Calendrier des examens */

export interface AmenagementEpreuve {
  kind: string;
  libelle: string;
  nombre: number;
  /** Noms des étudiants concernés : réservés aux rôles de gestion, jamais le motif. */
  noms: string[];
}

export interface EpreuveAffichee {
  id: string;
  source: "EVALUATION" | "SEANCE";
  titre: string;
  matiere: string;
  matiereId: string;
  /** Séance de l'épreuve (lien vers /cours/seance/<id>), salle (lien vers /salles/<id>). */
  seanceId: string | null;
  salleId: string | null;
  quand: string;
  quandTri: string;
  groupes: string;
  salle: string;
  duree: string;
  amenagements: AmenagementEpreuve[];
}

function resumerAmenagements(concernes: { nom: string; amenagements: Amenagement[] }[], date: Date, voirNoms: boolean): AmenagementEpreuve[] {
  const parType = new Map<string, string[]>();
  for (const c of concernes)
    for (const kind of new Set(amenagementsValides(c.amenagements, date).map((a) => a.kind))) parType.set(kind, [...(parType.get(kind) ?? []), c.nom]);
  return [...parType.entries()].map(([kind, noms]) => ({ kind, libelle: LIBELLE_AMENAGEMENT[kind] ?? kind, nombre: noms.length, noms: voirNoms ? noms.sort((a, b) => a.localeCompare(b, "fr")) : [] }));
}

export async function calendrierExamens(tx: TenantTx, ctx: ServerContext, voirNoms: boolean) {
  const depts = await departementsVisibles(tx, ctx);
  const depuis = new Date(Date.now() - 30 * 86_400_000);
  const evals = await tx.evaluation.findMany({
    where: {
      organizationId: ctx.organizationId,
      date: { gte: depuis },
      ...(depts ? { course: { departmentId: { in: depts } } } : {}),
    },
    include: { course: { select: { code: true, title: true, programId: true } }, group: { select: { name: true } } },
    orderBy: { date: "asc" },
  });
  const seances = await tx.session.findMany({
    where: {
      organizationId: ctx.organizationId,
      kind: { in: ["EVALUATION", "SAE"] },
      status: { not: "ANNULEE" },
      startsAt: { gte: depuis },
      ...(depts ? { departmentId: { in: depts } } : {}),
    },
    include: {
      course: { select: { code: true, title: true } },
      room: { select: { id: true, name: true } },
      groups: { include: { group: { select: { id: true, name: true } } } },
    },
    orderBy: { startsAt: "asc" },
  });
  const lignes: EpreuveAffichee[] = [];
  const conflits = [] as Parameters<typeof detecterConflits>[0];
  for (const e of evals) {
    const concernes = (await etudiantsEvaluation(tx, ctx.organizationId, e)).filter((c) => !c.demissionnaire);
    const date = e.date!;
    const resume = resumerAmenagements(concernes, date, voirNoms);
    lignes.push({
      id: `e-${e.id}`,
      source: "EVALUATION",
      titre: e.title,
      matiere: `${e.course.code} ${e.course.title}`,
      matiereId: e.courseId,
      seanceId: null,
      salleId: null,
      quand: formaterDate(date),
      quandTri: date.toISOString(),
      groupes: e.group?.name ?? "Promotion entière",
      salle: "À planifier",
      duree: "Durée normale, majorée pour les étudiants en tiers-temps",
      amenagements: resume,
    });
    conflits.push({ id: e.id, titre: `${e.title} (${e.course.code})`, date: date.toISOString().slice(0, 10), groupeIds: e.groupId ? [e.groupId] : [], programmeId: e.course.programId });
  }
  for (const s of seances) {
    const groupeIds = s.groups.map((g) => g.groupId);
    const inscrits = groupeIds.length
      ? await tx.enrollment.findMany({
          where: { organizationId: ctx.organizationId, status: { not: "DEMISSIONNAIRE" }, groups: { some: { groupId: { in: groupeIds } } } },
          select: { accommodations: { select: { kind: true, extraTimeRatio: true, validFrom: true, validUntil: true } }, student: { select: { firstName: true, lastName: true } } },
        })
      : [];
    const concernes = inscrits.map((i) => ({ nom: nomComplet(i.student), amenagements: i.accommodations }));
    const minutes = dureeMinutes(s.startsAt, s.endsAt);
    const ratio = concernes.reduce<number | null>((max, c) => {
      const m = majorationTemps(c.amenagements, s.startsAt);
      return m === null ? max : Math.max(max ?? 0, m);
    }, null);
    lignes.push({
      id: `s-${s.id}`,
      source: "SEANCE",
      titre: `Épreuve en séance (${s.kind})`,
      matiere: `${s.course.code} ${s.course.title}`,
      matiereId: s.courseId,
      seanceId: s.id,
      salleId: s.room?.id ?? null,
      quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
      quandTri: s.startsAt.toISOString(),
      groupes: s.groups.map((g) => g.group.name).join(", ") || "Aucun groupe",
      salle: s.room?.name ?? "Salle non attribuée",
      duree: `${minutes} min${ratio !== null ? `, ${dureeMajoree(minutes, ratio)} min avec tiers-temps` : ""}`,
      amenagements: resumerAmenagements(concernes, s.startsAt, voirNoms),
    });
  }
  lignes.sort((a, b) => a.quandTri.localeCompare(b.quandTri));
  return { lignes, conflits: detecterConflits(conflits) };
}

/* ------------------------------------------------------------------ Rattrapages (MakeUpRequest) */

export interface LigneRattrapage {
  id: string;
  evaluationId: string;
  matiereId: string;
  studentId: string;
  etudiant: string;
  evaluation: string;
  matiere: string;
  etat: "DEMANDE" | "ACCEPTE" | "REFUSE";
  motif: string;
  reponse: string;
  automatique: boolean;
  creeLe: string;
  /** Date de passation fixée avec le secrétariat. */
  planifieLe: string | null;
}

export async function listeRattrapages(tx: TenantTx, ctx: ServerContext, filtre: { etudiantId?: string; matiereIds?: string[] | null }): Promise<LigneRattrapage[]> {
  const rows = await tx.makeUpRequest.findMany({
    where: {
      organizationId: ctx.organizationId,
      ...(filtre.etudiantId ? { studentId: filtre.etudiantId } : {}),
      ...(filtre.matiereIds ? { evaluation: { courseId: { in: filtre.matiereIds } } } : {}),
    },
    include: {
      evaluation: { select: { title: true, courseId: true, course: { select: { code: true, title: true } } } },
      student: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return rows.map((r) => ({
    id: r.id,
    evaluationId: r.evaluationId,
    matiereId: r.evaluation.courseId,
    studentId: r.studentId,
    etudiant: nomComplet(r.student),
    evaluation: r.evaluation.title,
    matiere: `${r.evaluation.course.code} ${r.evaluation.course.title}`,
    etat: r.status,
    motif: r.reason,
    reponse: r.response ?? "",
    automatique: r.automatic,
    creeLe: formaterDate(r.createdAt),
    planifieLe: r.scheduledAt ? formaterDateHeure(r.scheduledAt) : null,
  }));
}

/** Évaluations manquées par l'étudiant (absent, absence justifiée, défaillant), sans demande déjà déposée. */
export async function evaluationsRattrapables(tx: TenantTx, ctx: ServerContext) {
  const notes = await tx.grade.findMany({
    where: { organizationId: ctx.organizationId, studentId: ctx.userId, status: { in: ["ABSENT", "ABSENT_JUSTIFIE", "DEFAILLANT"] } },
    include: { evaluation: { include: { course: { select: { code: true, title: true } } } } },
  });
  const existantes = await tx.makeUpRequest.findMany({
    where: { organizationId: ctx.organizationId, studentId: ctx.userId, evaluationId: { in: notes.map((n) => n.evaluationId) } },
    select: { evaluationId: true },
  });
  const deja = new Set(existantes.map((e) => e.evaluationId));
  return notes
    .filter((n) => !deja.has(n.evaluationId))
    .map((n) => ({ id: n.evaluationId, label: `${n.evaluation.title} (${n.evaluation.course.code})${n.evaluation.date ? `, ${formaterDate(n.evaluation.date)}` : ""}` }));
}

/* ------------------------------------------------------------------ Validation et jury */

export interface LigneSemestre {
  id: string;
  nom: string;
  numero: string;
  ues: ResultatUE[];
  moyenne: number | null;
  statut: StatutSemestre;
  defaillant: boolean;
  bloquants: string[];
  propose: string | null;
  explication: string;
  decision: string | null;
  decisionLibelle: string | null;
  decisionMotif: string;
  heuresNonJustifiees: number;
  amenagements: boolean;
}

export async function tableauSemestre(tx: TenantTx, ctx: ServerContext, option: OptionSemestre, regles: ReglesScolarite) {
  const d = await chargerSemestre(tx, ctx, option.periodId, option.programId, { publieesSeulement: false });
  const ids = d.etudiants.map((e) => e.id);
  const resultats = await tx.semesterResult.findMany({
    where: { organizationId: ctx.organizationId, periodId: option.periodId, studentId: { in: ids } },
    include: { decisions: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const decisions = new Map(resultats.map((r) => [r.studentId, r.decisions[0] ?? null]));
  const absences = await tx.absence.findMany({
    where: { organizationId: ctx.organizationId, studentId: { in: ids }, status: "NON_JUSTIFIEE" },
    select: { studentId: true, startsAt: true, endsAt: true },
  });
  const heures = new Map<string, number>();
  for (const a of absences) heures.set(a.studentId, (heures.get(a.studentId) ?? 0) + dureeHeures(a.startsAt, a.endsAt));
  const verrou = await lireVerrouJury(tx, ctx.organizationId, option.periodId, option.programId);
  const lignes: LigneSemestre[] = d.etudiants.map((e) => {
    const r = calculerPourEtudiant(d, e.id, regles);
    const p = proposerDecision(r);
    const dec = decisions.get(e.id);
    // Décision enregistrée sans code (ancienne saisie) : on retrouve le premier code qui porte la même décision.
    const code = dec ? (dec.code ?? regles.codesJury.find((c) => c.outcome === dec.outcome)?.code ?? null) : null;
    const def = code ? regles.codesJury.find((c) => c.code === code) : null;
    return {
      id: e.id,
      nom: e.nom,
      numero: e.numero,
      ues: r.ues,
      moyenne: r.moyenne,
      statut: r.statut,
      defaillant: r.defaillant,
      bloquants: r.bloquants,
      propose: p.code,
      explication: p.explication,
      decision: code,
      decisionLibelle: def?.label ?? null,
      decisionMotif: dec?.comment ?? "",
      heuresNonJustifiees: Math.round((heures.get(e.id) ?? 0) * 100) / 100,
      amenagements: amenagementsValides(e.amenagements, new Date()).length > 0,
    };
  });
  return { lignes, ues: d.ues, verrou };
}
