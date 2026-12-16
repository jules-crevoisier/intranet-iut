import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { calculerSemestre, type EvaluationCalcul, type Note, type ResultatSemestre, type UECalcul } from "./calcul";
import { normaliserRegles, type ReglesScolarite } from "./regles";

/* ------------------------------------------------------------------ Réglages et coffre (OrganizationSetting) */

export const CLE_REGLES = "scolarite:regles";
export const prefixeDossier = "scolarite:dossier:";
export const cleDossier = (id: string) => `${prefixeDossier}${id}`;
export const cleAppel = (sessionId: string) => `scolarite:appel:${sessionId}`;
export const cleRattrapage = (evaluationId: string, studentId: string) => `scolarite:rattrapage:${evaluationId}:${studentId}`;
export const cleJury = (periodId: string, programId: string) => `scolarite:jury:${periodId}:${programId}`;

/** Les réglages de scolarité sont portés par le nœud racine (établissement). */
export async function lireReglage(tx: TenantTx, organizationId: string, cle: string): Promise<unknown | null> {
  const s = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId: organizationId, key: cle } } });
  return s?.value ?? null;
}

export async function ecrireReglage(tx: TenantTx, organizationId: string, cle: string, valeur: unknown) {
  const value = valeur as object;
  await tx.organizationSetting.upsert({
    where: { scopeId_key: { scopeId: organizationId, key: cle } },
    create: { organizationId, scopeId: organizationId, key: cle, value },
    update: { value },
  });
}

export async function supprimerReglage(tx: TenantTx, organizationId: string, cle: string) {
  await tx.organizationSetting.deleteMany({ where: { organizationId, scopeId: organizationId, key: cle } });
}

export async function lireRegles(tx: TenantTx, organizationId: string): Promise<ReglesScolarite> {
  return normaliserRegles(await lireReglage(tx, organizationId, CLE_REGLES));
}

/** Dossier de justificatif : le « coffre » (pièce simulée par une clé de stockage), séparé de la base métier. */
export interface DossierJustificatif {
  dossierId: string;
  studentId: string;
  absenceIds: string[];
  motifId: string;
  motifLabel: string;
  commentaire: string;
  piece: { cle: string; nom: string; taille: number; type: string } | null;
  depotLe: string;
  tardif: boolean;
  etat: "EN_ATTENTE" | "COMPLEMENT" | "DECIDE";
  complementDemande?: string;
  /** Date de suppression automatique de la pièce (après décision). */
  supprimerLe: string | null;
}

export async function lireDossiers(tx: TenantTx, organizationId: string): Promise<DossierJustificatif[]> {
  const rows = await tx.organizationSetting.findMany({
    where: { organizationId, scopeId: organizationId, key: { startsWith: prefixeDossier } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => r.value as unknown as DossierJustificatif);
}

/** Écriture d'une ligne du journal d'audit (jamais de donnée de santé dans le détail). */
export async function auditer(
  tx: TenantTx,
  ctx: ServerContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
) {
  await tx.auditLog.create({
    data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, details: (details ?? {}) as object },
  });
}

/* ------------------------------------------------------------------ Périmètre */

/** Départements visibles : le département de rattachement, ou tous pour un rôle d'établissement. */
export async function departementsVisibles(tx: TenantTx, ctx: ServerContext): Promise<string[] | null> {
  const node = await tx.organization.findFirst({ where: { id: ctx.scopeId, organizationId: ctx.organizationId }, select: { kind: true } });
  return node?.kind === "DEPARTEMENT" ? [ctx.scopeId] : null;
}

export function nomComplet(u: { firstName: string; lastName: string }) {
  return `${u.firstName} ${u.lastName.toLocaleUpperCase("fr-FR")}`;
}

/* ------------------------------------------------------------------ Semestres et calculs */

export interface OptionSemestre {
  id: string;
  periodId: string;
  programId: string;
  label: string;
}

/** Couples semestre / parcours qui ont des UE, dans le périmètre visible. */
export async function listerSemestres(tx: TenantTx, ctx: ServerContext, depts: string[] | null): Promise<OptionSemestre[]> {
  const ues = await tx.teachingUnit.findMany({
    where: { organizationId: ctx.organizationId, ...(depts ? { program: { departmentId: { in: depts } } } : {}) },
    select: { periodId: true, programId: true, period: { select: { code: true, number: true, academicYear: { select: { label: true, startsOn: true } } } }, program: { select: { name: true } } },
  });
  const vus = new Map<string, OptionSemestre & { tri: number }>();
  for (const u of ues) {
    const id = `${u.periodId}:${u.programId}`;
    if (!vus.has(id))
      vus.set(id, {
        id,
        periodId: u.periodId,
        programId: u.programId,
        label: `${u.period.code} ${u.period.academicYear.label} – ${u.program.name}`,
        tri: u.period.academicYear.startsOn.getTime() * 10 + u.period.number,
      });
  }
  return [...vus.values()].sort((a, b) => b.tri - a.tri).map((o) => ({ id: o.id, periodId: o.periodId, programId: o.programId, label: o.label }));
}

export interface MatiereInfo {
  id: string;
  code: string;
  titre: string;
}
export interface EvaluationInfo {
  id: string;
  courseId: string;
  titre: string;
  kind: string;
  date: Date | null;
  poids: number;
  bareme: number;
  publiee: boolean;
  groupId: string | null;
}
export interface DonneesSemestre {
  periodId: string;
  programId: string;
  ues: UECalcul[];
  competences: Map<string, { code: string; nom: string }>;
  matieres: Map<string, MatiereInfo>;
  evaluations: EvaluationInfo[];
  nomsMatieres: Record<string, string>;
  /** studentId -> evaluationId -> note */
  notes: Map<string, Map<string, { note: Note; commentaire: string | null }>>;
  /** studentId -> groupes */
  groupes: Map<string, Set<string>>;
  etudiants: { id: string; nom: string; numero: string; amenagements: string[] }[];
}

/** Charge tout ce qu'il faut pour calculer un semestre, pour les étudiants donnés (ou tous les inscrits). */
export async function chargerSemestre(
  tx: TenantTx,
  ctx: ServerContext,
  periodId: string,
  programId: string,
  opts: { etudiantIds?: string[]; publieesSeulement: boolean },
): Promise<DonneesSemestre> {
  const org = ctx.organizationId;
  const period = await tx.period.findFirst({ where: { id: periodId, organizationId: org }, select: { academicYearId: true } });
  const ues = await tx.teachingUnit.findMany({
    where: { organizationId: org, periodId, programId },
    include: { competency: { select: { id: true, code: true, name: true } }, coefficients: { select: { courseId: true, coefficient: true } } },
    orderBy: { code: "asc" },
  });
  const courses = await tx.course.findMany({
    where: { organizationId: org, periodId, programId },
    select: { id: true, code: true, title: true },
    orderBy: { code: "asc" },
  });
  const evals = await tx.evaluation.findMany({
    where: { organizationId: org, periodId, course: { programId }, ...(opts.publieesSeulement ? { published: true } : {}) },
    orderBy: [{ date: "asc" }, { title: "asc" }],
  });
  const enrollments = period
    ? await tx.enrollment.findMany({
        where: {
          organizationId: org,
          programId,
          academicYearId: period.academicYearId,
          status: { in: ["INSCRIT", "REDOUBLANT"] },
          ...(opts.etudiantIds ? { studentId: { in: opts.etudiantIds } } : {}),
        },
        include: {
          student: { select: { id: true, firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } },
          groups: { select: { groupId: true } },
        },
      })
    : [];
  const studentIds = enrollments.map((e) => e.studentId);
  const grades = studentIds.length
    ? await tx.grade.findMany({
        where: { organizationId: org, studentId: { in: studentIds }, evaluationId: { in: evals.map((e) => e.id) } },
        select: { studentId: true, evaluationId: true, status: true, value: true, comment: true },
      })
    : [];

  const notes: DonneesSemestre["notes"] = new Map();
  for (const g of grades) {
    const m = notes.get(g.studentId) ?? new Map();
    m.set(g.evaluationId, { note: { statut: g.status, valeur: g.value === null ? null : Number(g.value) }, commentaire: g.comment });
    notes.set(g.studentId, m);
  }
  const groupes = new Map(enrollments.map((e) => [e.studentId, new Set(e.groups.map((g) => g.groupId))]));
  const competences = new Map<string, { code: string; nom: string }>();
  for (const u of ues) if (u.competency) competences.set(u.competency.id, { code: u.competency.code, nom: u.competency.name });
  const matieres = new Map(courses.map((c) => [c.id, { id: c.id, code: c.code, titre: c.title }]));

  return {
    periodId,
    programId,
    ues: ues.map((u) => ({
      id: u.id,
      code: u.code,
      nom: u.name,
      ects: u.ects ?? 0,
      competenceId: u.competencyId,
      matieres: u.coefficients.map((c) => ({ matiereId: c.courseId, coefficient: c.coefficient })),
    })),
    competences,
    matieres,
    evaluations: evals.map((e) => ({
      id: e.id,
      courseId: e.courseId,
      titre: e.title,
      kind: e.kind,
      date: e.date,
      poids: e.weight,
      bareme: e.maxScore,
      publiee: e.published,
      groupId: e.groupId,
    })),
    nomsMatieres: Object.fromEntries(courses.map((c) => [c.id, `${c.code} ${c.title}`])),
    notes,
    groupes,
    etudiants: enrollments
      .map((e) => ({
        id: e.studentId,
        nom: nomComplet(e.student),
        numero: e.student.studentProfile?.studentNumber ?? "",
        amenagements: e.accommodations,
      }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
  };
}

/** Évaluations qui concernent un étudiant, au format du calcul. */
export function evaluationsPourEtudiant(d: DonneesSemestre, studentId: string): EvaluationCalcul[] {
  const groupes = d.groupes.get(studentId) ?? new Set<string>();
  const notes = d.notes.get(studentId);
  return d.evaluations
    .filter((e) => !e.groupId || groupes.has(e.groupId))
    .map((e) => ({ id: e.id, matiereId: e.courseId, poids: e.poids, bareme: e.bareme, note: notes?.get(e.id)?.note ?? null }));
}

export function calculerPourEtudiant(d: DonneesSemestre, studentId: string, regles: ReglesScolarite): ResultatSemestre {
  return calculerSemestre({
    ues: d.ues,
    evaluations: evaluationsPourEtudiant(d, studentId),
    regles,
    nomsMatieres: d.nomsMatieres,
  });
}

/** Pour les écrans publics seulement : les notes d'évaluations non publiées ne sont jamais chargées (voir publieesSeulement). */
export const codeVersOutcome = (regles: ReglesScolarite, code: string) => regles.codesJury.find((c) => c.code === code);

/* ------------------------------------------------------------------ Évaluations */

export interface EtudiantEval {
  id: string;
  nom: string;
  numero: string;
  amenagements: string[];
  demissionnaire: boolean;
}

/** Étudiants concernés par une évaluation : parcours du cours, année du semestre, groupe éventuel. */
export async function etudiantsEvaluation(
  tx: TenantTx,
  organizationId: string,
  ev: { courseId: string; periodId: string; groupId: string | null },
): Promise<EtudiantEval[]> {
  const course = await tx.course.findFirst({ where: { id: ev.courseId, organizationId }, select: { programId: true } });
  const period = await tx.period.findFirst({ where: { id: ev.periodId, organizationId }, select: { academicYearId: true } });
  if (!course || !period) return [];
  const rows = await tx.enrollment.findMany({
    where: {
      organizationId,
      programId: course.programId,
      academicYearId: period.academicYearId,
      ...(ev.groupId ? { groups: { some: { groupId: ev.groupId } } } : {}),
    },
    include: { student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } } },
  });
  return rows
    .map((e) => ({
      id: e.studentId,
      nom: nomComplet(e.student),
      numero: e.student.studentProfile?.studentNumber ?? "",
      amenagements: e.accommodations,
      demissionnaire: e.status === "DEMISSIONNAIRE",
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** Le rôle peut-il gérer les notes de cette matière ? Intervenant de la matière, ou gestion du département. */
export async function peutGererMatiere(
  tx: TenantTx,
  ctx: ServerContext,
  courseId: string,
  role: { gestion: boolean },
): Promise<{ ok: boolean; delegue: boolean }> {
  const course = await tx.course.findFirst({ where: { id: courseId, organizationId: ctx.organizationId }, select: { departmentId: true } });
  if (!course) return { ok: false, delegue: false };
  const staff = await tx.courseStaff.findFirst({
    where: { organizationId: ctx.organizationId, courseId, teacherId: ctx.userId },
    select: { lead: true },
  });
  if (role.gestion) {
    const depts = await departementsVisibles(tx, ctx);
    if (!depts || depts.includes(course.departmentId)) return { ok: true, delegue: true };
  }
  return { ok: !!staff, delegue: !!staff?.lead };
}
