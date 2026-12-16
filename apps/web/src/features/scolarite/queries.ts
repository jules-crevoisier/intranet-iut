import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { compteurs, dateLimiteDepot, depotEnRetard, dureeHeures, dureeMinutes, typeAbsence, type LigneCompteur } from "./absences";
import {
  cleAppel,
  cleRattrapage,
  departementsVisibles,
  etudiantsEvaluation,
  lireDossiers,
  nomComplet,
  type DossierJustificatif,
} from "./data";
import { aTiersTemps, detecterConflits } from "./examens";
import { calculerPourEtudiant, chargerSemestre, cleJury, type OptionSemestre } from "./data";
import { proposerDecision, type ResultatUE, type StatutSemestre } from "./calcul";
import type { VerrouJury } from "./actions";
import { formaterDate, formaterDateHeure, formaterHeure } from "./libelles";
import type { ReglesScolarite } from "./regles";
import type { Rattrapage } from "./actions";

/* ------------------------------------------------------------------ Absences d'un étudiant */

export type StatutAbsenceAffiche = "NON_JUSTIFIEE" | "DEPOSE" | "COMPLEMENT" | "JUSTIFIEE" | "REFUSEE";

export interface LigneAbsence {
  id: string;
  date: string;
  horaire: string;
  matiere: string;
  type: "ABSENCE" | "RETARD";
  heures: number;
  minutes: number;
  statut: StatutAbsenceAffiche;
  motif: string;
  limite: string | null;
  limiteDepassee: boolean;
  dossierId: string | null;
  complement: string | null;
  aPiece: boolean;
  deposable: boolean;
}

export async function absencesEtudiant(tx: TenantTx, ctx: ServerContext, studentId: string, regles: ReglesScolarite) {
  const maintenant = new Date();
  const absences = await tx.absence.findMany({
    where: { organizationId: ctx.organizationId, studentId },
    include: { session: { include: { course: { select: { code: true, title: true } } } }, justification: true },
    orderBy: { startsAt: "desc" },
  });
  const dossiers = (await lireDossiers(tx, ctx.organizationId)).filter((d) => d.studentId === studentId);
  const parAbsence = new Map<string, DossierJustificatif>();
  for (const d of dossiers) for (const id of d.absenceIds) parAbsence.set(id, d);

  const lignes: LigneAbsence[] = absences.map((a) => {
    const d = parAbsence.get(a.id);
    const limite = dateLimiteDepot(a.endsAt, regles.absences.delaiDepotJours);
    const type = typeAbsence(a.startsAt, a.endsAt, a.session?.startsAt ?? null, a.session?.endsAt ?? null);
    let statut: StatutAbsenceAffiche = "NON_JUSTIFIEE";
    if (a.status === "JUSTIFIEE") statut = "JUSTIFIEE";
    else if (a.status === "EN_ATTENTE") statut = d?.etat === "COMPLEMENT" ? "COMPLEMENT" : "DEPOSE";
    else if (a.justification?.status === "REFUSEE") statut = "REFUSEE";
    return {
      id: a.id,
      date: formaterDate(a.startsAt),
      horaire: `${formaterHeure(a.startsAt)}–${formaterHeure(a.endsAt)}`,
      matiere: a.session?.course ? `${a.session.course.code} ${a.session.course.title}` : "Séance non précisée",
      type,
      heures: dureeHeures(a.startsAt, a.endsAt),
      minutes: dureeMinutes(a.startsAt, a.endsAt),
      statut,
      // Seule la décision générique est affichée ; le motif déclaré reste dans le dossier.
      motif: a.justification?.decisionNote ?? "",
      limite: statut === "NON_JUSTIFIEE" || statut === "REFUSEE" ? formaterDate(limite) : null,
      limiteDepassee: (statut === "NON_JUSTIFIEE" || statut === "REFUSEE") && depotEnRetard(a.endsAt, regles.absences.delaiDepotJours, maintenant),
      dossierId: d?.dossierId ?? null,
      complement: statut === "COMPLEMENT" ? (d?.complementDemande ?? null) : null,
      aPiece: !!d?.piece,
      deposable: statut === "NON_JUSTIFIEE" || statut === "REFUSEE",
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
    include: { student: { select: { firstName: true, lastName: true } }, session: { select: { startsAt: true, endsAt: true } } },
  });
  const parEtudiant = new Map<string, { nom: string; lignes: LigneCompteur[] }>();
  for (const a of absences) {
    const e = parEtudiant.get(a.studentId) ?? { nom: nomComplet(a.student), lignes: [] };
    e.lignes.push({
      statut: a.status,
      heures: dureeHeures(a.startsAt, a.endsAt),
      type: typeAbsence(a.startsAt, a.endsAt, a.session?.startsAt ?? null, a.session?.endsAt ?? null),
      minutes: dureeMinutes(a.startsAt, a.endsAt),
    });
    parEtudiant.set(a.studentId, e);
  }
  return [...parEtudiant.entries()]
    .map(([id, e]) => {
      const c = compteurs(e.lignes, regles.absences.retardEquivalentAbsenceMin);
      return { id, nom: e.nom, ...c, nombre: e.lignes.length, auDessus: regles.absences.seuilHeures > 0 && c.nonJustifiees >= regles.absences.seuilHeures };
    })
    .sort((a, b) => b.nonJustifiees - a.nonJustifiees || a.nom.localeCompare(b.nom, "fr"));
}

/* ------------------------------------------------------------------ File des justificatifs */

export interface LigneDossier {
  id: string;
  etudiant: string;
  depot: string;
  depotTri: string;
  motif: string;
  commentaire: string;
  absences: string[];
  aPiece: boolean;
  pieceNom: string;
  etat: DossierJustificatif["etat"];
  complement: string;
  tardif: boolean;
  echeance: string | null;
  suivi: string;
}

export async function fileJustificatifs(tx: TenantTx, ctx: ServerContext) {
  const dossiers = await lireDossiers(tx, ctx.organizationId);
  const etudiants = await tx.user.findMany({
    where: { organizationId: ctx.organizationId, id: { in: [...new Set(dossiers.map((d) => d.studentId))] } },
    select: { id: true, firstName: true, lastName: true },
  });
  const noms = new Map(etudiants.map((u) => [u.id, nomComplet(u)]));
  const abs = await tx.absence.findMany({
    where: { organizationId: ctx.organizationId, id: { in: dossiers.flatMap((d) => d.absenceIds) } },
    include: { session: { include: { course: { select: { code: true } } } } },
  });
  const parId = new Map(abs.map((a) => [a.id, a]));
  const lignes: LigneDossier[] = dossiers
    .map((d) => ({
      id: d.dossierId,
      etudiant: noms.get(d.studentId) ?? "Étudiant inconnu",
      depot: formaterDateHeure(new Date(d.depotLe)),
      depotTri: d.depotLe,
      motif: d.motifLabel,
      commentaire: d.commentaire,
      absences: d.absenceIds.flatMap((id) => {
        const a = parId.get(id);
        return a ? [`${formaterDate(a.startsAt)}, ${formaterHeure(a.startsAt)}–${formaterHeure(a.endsAt)}${a.session?.course ? ` (${a.session.course.code})` : ""}`] : [];
      }),
      aPiece: !!d.piece,
      pieceNom: d.piece?.nom ?? "",
      etat: d.etat,
      complement: d.complementDemande ?? "",
      tardif: d.tardif,
      echeance: d.supprimerLe ? formaterDate(new Date(d.supprimerLe)) : null,
      suivi: d.dossierId.slice(0, 8).toUpperCase(),
    }))
    .sort((a, b) => a.depotTri.localeCompare(b.depotTri));
  return lignes;
}

/** Dossiers d'un étudiant, pour qu'il consulte et supprime ses propres pièces. */
export async function mesDossiers(tx: TenantTx, ctx: ServerContext): Promise<{ id: string; suivi: string; depot: string; etat: DossierJustificatif["etat"]; aPiece: boolean; pieceNom: string; complement: string; motif: string }[]> {
  return (await lireDossiers(tx, ctx.organizationId))
    .filter((d) => d.studentId === ctx.userId)
    .map((d) => ({
      id: d.dossierId,
      suivi: d.dossierId.slice(0, 8).toUpperCase(),
      depot: formaterDateHeure(new Date(d.depotLe)),
      etat: d.etat,
      aPiece: !!d.piece,
      pieceNom: d.piece?.nom ?? "",
      complement: d.complementDemande ?? "",
      motif: d.motifLabel,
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

export async function seancesAppel(tx: TenantTx, ctx: ServerContext, tous: boolean): Promise<SeanceAppel[]> {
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
  const marqueurs = await tx.organizationSetting.findMany({
    where: { organizationId: ctx.organizationId, scopeId: ctx.organizationId, key: { in: seances.map((s) => cleAppel(s.id)) } },
    select: { key: true },
  });
  const clos = new Set(marqueurs.map((m) => m.key));
  return seances.map((s) => ({
    id: s.id,
    titre: `${s.course.code} ${s.course.title} (${s.kind})`,
    quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
    groupes: s.groups.map((g) => g.group.name).join(", ") || "Aucun groupe affecté",
    clos: clos.has(cleAppel(s.id)),
    annulee: s.status === "ANNULEE",
  }));
}

export interface EtudiantAppel {
  id: string;
  nom: string;
  numero: string;
  statut: "PRESENT" | "ABSENT" | "RETARD";
  minutes: number;
  justifie: boolean;
  /** Absence déjà enregistrée par un autre biais (justificatif) : affichée en lecture. */
  note: string;
}

export async function detailAppel(tx: TenantTx, ctx: ServerContext, sessionId: string) {
  const s = await tx.session.findFirst({
    where: { id: sessionId, organizationId: ctx.organizationId },
    include: {
      course: { select: { code: true, title: true } },
      groups: { include: { group: { select: { id: true, name: true } } } },
      teachers: { select: { teacherId: true } },
      room: { select: { name: true } },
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
              accommodations: true,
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
    const minutes = a ? dureeMinutes(a.startsAt, a.endsAt) : 0;
    const duree = dureeMinutes(s.startsAt, s.endsAt);
    etudiants.push({
      id,
      nom,
      numero,
      statut: !a ? "PRESENT" : minutes > 0 && minutes < duree ? "RETARD" : "ABSENT",
      minutes: a && minutes < duree ? minutes : 10,
      justifie: a?.status === "JUSTIFIEE",
      note: info,
    });
  };
  for (const i of inscrits) {
    const e = i.enrollment;
    ajouter(e.studentId, nomComplet(e.student), e.student.studentProfile?.studentNumber ?? "", e.regime === "ALTERNANCE" ? "Alternant : les semaines en entreprise ne comptent pas comme absences IUT." : "");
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
  const marqueur = await tx.organizationSetting.findUnique({
    where: { scopeId_key: { scopeId: ctx.organizationId, key: cleAppel(sessionId) } },
  });
  const closLe = marqueur ? new Date((marqueur.value as { closLe: string }).closLe) : null;
  return {
    id: s.id,
    titre: `${s.course.code} ${s.course.title}`,
    kind: s.kind,
    quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
    salle: s.room?.name ?? null,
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
        where: { organizationId: ctx.organizationId, studentId: { in: etudiants.map((e) => e.id) }, status: "NON_JUSTIFIEE", ...fenetre },
        select: { studentId: true },
      })
    : [];
  const absentsSet = new Set(absents.map((a) => a.studentId));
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
        tiersTemps: aTiersTemps(e.amenagements),
        demissionnaire: e.demissionnaire,
        absenceNonJustifiee: absentsSet.has(e.id),
        statut: (n ? n.status : "ATTENTE") as "NOTE" | "ABSENT" | "DISPENSE" | "DEFAILLANT" | "ATTENTE",
        valeur: n && n.status === "NOTE" && n.value !== null ? String(Number(n.value)).replace(".", ",") : "",
        commentaire: n?.comment ?? "",
      };
    }),
    historique,
  };
}

/* ------------------------------------------------------------------ Calendrier des examens */

export interface EpreuveAffichee {
  id: string;
  source: "EVALUATION" | "SEANCE";
  titre: string;
  matiere: string;
  quand: string;
  quandTri: string;
  groupes: string;
  salle: string;
  duree: string;
  tiersTemps: number;
  tiersTempsNoms: string[];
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
      room: { select: { name: true } },
      groups: { include: { group: { select: { id: true, name: true } } } },
    },
    orderBy: { startsAt: "asc" },
  });
  const lignes: EpreuveAffichee[] = [];
  const conflits = [] as Parameters<typeof detecterConflits>[0];
  for (const e of evals) {
    const concernes = await etudiantsEvaluation(tx, ctx.organizationId, e);
    const tt = concernes.filter((c) => !c.demissionnaire && aTiersTemps(c.amenagements));
    lignes.push({
      id: `e-${e.id}`,
      source: "EVALUATION",
      titre: e.title,
      matiere: `${e.course.code} ${e.course.title}`,
      quand: formaterDate(e.date!),
      quandTri: e.date!.toISOString(),
      groupes: e.group?.name ?? "Promotion entière",
      salle: "À planifier",
      duree: "Durée normale, majorée d’un tiers pour les étudiants concernés",
      tiersTemps: tt.length,
      tiersTempsNoms: voirNoms ? tt.map((t) => t.nom) : [],
    });
    conflits.push({ id: e.id, titre: `${e.title} (${e.course.code})`, date: e.date!.toISOString().slice(0, 10), groupeIds: e.groupId ? [e.groupId] : [], programmeId: e.course.programId });
  }
  for (const s of seances) {
    const groupeIds = s.groups.map((g) => g.groupId);
    const inscrits = groupeIds.length
      ? await tx.enrollment.findMany({
          where: { organizationId: ctx.organizationId, status: { not: "DEMISSIONNAIRE" }, groups: { some: { groupId: { in: groupeIds } } } },
          select: { accommodations: true, student: { select: { firstName: true, lastName: true } } },
        })
      : [];
    const tt = inscrits.filter((i) => aTiersTemps(i.accommodations));
    const minutes = dureeMinutes(s.startsAt, s.endsAt);
    lignes.push({
      id: `s-${s.id}`,
      source: "SEANCE",
      titre: `Épreuve en séance (${s.kind})`,
      matiere: `${s.course.code} ${s.course.title}`,
      quand: `${formaterDate(s.startsAt)}, ${formaterHeure(s.startsAt)}–${formaterHeure(s.endsAt)}`,
      quandTri: s.startsAt.toISOString(),
      groupes: s.groups.map((g) => g.group.name).join(", ") || "Aucun groupe",
      salle: s.room?.name ?? "Salle non attribuée",
      duree: `${minutes} min${tt.length ? `, ${Math.ceil((minutes * 4) / 3)} min avec tiers-temps` : ""}`,
      tiersTemps: tt.length,
      tiersTempsNoms: voirNoms ? tt.map((t) => nomComplet(t.student)) : [],
    });
  }
  lignes.sort((a, b) => a.quandTri.localeCompare(b.quandTri));
  return { lignes, conflits: detecterConflits(conflits) };
}

/* ------------------------------------------------------------------ Rattrapages */

export interface LigneRattrapage {
  id: string;
  evaluationId: string;
  studentId: string;
  etudiant: string;
  evaluation: string;
  matiere: string;
  etat: Rattrapage["etat"];
  motif: string;
  reponse: string;
  automatique: boolean;
  creeLe: string;
}

export async function listeRattrapages(tx: TenantTx, ctx: ServerContext, filtre: { etudiantId?: string; matiereIds?: string[] | null }): Promise<LigneRattrapage[]> {
  const rows = await tx.organizationSetting.findMany({
    where: { organizationId: ctx.organizationId, scopeId: ctx.organizationId, key: { startsWith: "scolarite:rattrapage:" } },
    orderBy: { createdAt: "desc" },
  });
  const demandes = rows.map((r) => r.value as unknown as Rattrapage).filter((d) => !filtre.etudiantId || d.studentId === filtre.etudiantId);
  if (!demandes.length) return [];
  const evals = await tx.evaluation.findMany({
    where: { organizationId: ctx.organizationId, id: { in: [...new Set(demandes.map((d) => d.evaluationId))] } },
    include: { course: { select: { code: true, title: true } } },
  });
  const parId = new Map(evals.map((e) => [e.id, e]));
  const users = await tx.user.findMany({
    where: { organizationId: ctx.organizationId, id: { in: [...new Set(demandes.map((d) => d.studentId))] } },
    select: { id: true, firstName: true, lastName: true },
  });
  const noms = new Map(users.map((u) => [u.id, nomComplet(u)]));
  return demandes
    .filter((d) => {
      const e = parId.get(d.evaluationId);
      return e && (!filtre.matiereIds || filtre.matiereIds.includes(e.courseId));
    })
    .map((d) => {
      const e = parId.get(d.evaluationId)!;
      return {
        id: `${d.evaluationId}:${d.studentId}`,
        evaluationId: d.evaluationId,
        studentId: d.studentId,
        etudiant: noms.get(d.studentId) ?? "Étudiant",
        evaluation: e.title,
        matiere: `${e.course.code} ${e.course.title}`,
        etat: d.etat,
        motif: d.motif,
        reponse: d.reponse ?? "",
        automatique: !!d.automatique,
        creeLe: formaterDate(new Date(d.creeLe)),
      };
    });
}

/** Évaluations manquées par l'étudiant, sans demande déjà déposée. */
export async function evaluationsRattrapables(tx: TenantTx, ctx: ServerContext) {
  const notes = await tx.grade.findMany({
    where: { organizationId: ctx.organizationId, studentId: ctx.userId, status: { in: ["ABSENT", "DEFAILLANT"] } },
    include: { evaluation: { include: { course: { select: { code: true, title: true } } } } },
  });
  const existantes = await tx.organizationSetting.findMany({
    where: { organizationId: ctx.organizationId, scopeId: ctx.organizationId, key: { in: notes.map((n) => cleRattrapage(n.evaluationId, ctx.userId)) } },
    select: { key: true },
  });
  const deja = new Set(existantes.map((e) => e.key));
  return notes
    .filter((n) => !deja.has(cleRattrapage(n.evaluationId, ctx.userId)))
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
  const verrou = (await tx.organizationSetting
    .findUnique({ where: { scopeId_key: { scopeId: ctx.organizationId, key: cleJury(option.periodId, option.programId) } } })
    .then((s) => (s?.value ?? null) as VerrouJury | null));
  const lignes: LigneSemestre[] = d.etudiants.map((e) => {
    const r = calculerPourEtudiant(d, e.id, regles);
    const p = proposerDecision(r);
    const dec = decisions.get(e.id);
    const code = dec?.comment?.match(/^\[([A-Z0-9]+)\]/)?.[1] ?? null;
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
      decisionMotif: dec?.comment?.replace(/^\[[A-Z0-9]+\]\s*/, "") ?? "",
      heuresNonJustifiees: Math.round((heures.get(e.id) ?? 0) * 100) / 100,
      amenagements: e.amenagements.length > 0,
    };
  });
  return { lignes, ues: d.ues, verrou };
}
