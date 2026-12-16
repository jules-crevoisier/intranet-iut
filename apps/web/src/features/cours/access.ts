/**
 * Règles d'accès aux cours (spec 03), version pure et testable.
 * Les requêtes (queries.ts) appliquent les mêmes règles côté base ; ce fichier sert de référence
 * pour une page isolée.
 */

export type PageVisibility = "ENSEIGNANTS" | "INSCRITS" | "ORGANISATION";

export const visibilityLabels: Record<PageVisibility, string> = {
  ENSEIGNANTS: "Équipe pédagogique",
  INSCRITS: "Étudiants inscrits à la matière",
  ORGANISATION: "Tout l’établissement",
};

/** Statut d'une version annuelle de cours, déduit de l'année universitaire de la matière. */
export type VersionStatus = "ACTIVE" | "ARCHIVEE" | "A_VENIR";

export const versionLabels: Record<VersionStatus, string> = {
  ACTIVE: "Version active",
  ARCHIVEE: "Archivée",
  A_VENIR: "À venir (brouillon)",
};

export function versionStatus(yearStartsOn: Date, currentYearStartsOn: Date): VersionStatus {
  const a = yearStartsOn.getTime();
  const b = currentYearStartsOn.getTime();
  return a === b ? "ACTIVE" : a < b ? "ARCHIVEE" : "A_VENIR";
}

/** Relation de l'utilisateur avec un cours donné. */
export type Relation = "equipe" | "inscrit" | "autre";

export interface Viewer {
  userId: string;
  dbRole: string;
  /** Matières dont l'utilisateur est intervenant (toutes années). */
  staffCourseIds: string[];
  /** Codes de ces matières : l'équipe lit les archives des autres années. */
  staffCodes: string[];
  /** Inscriptions : (année, parcours). */
  enrollments: { academicYearId: string; programId: string }[];
}

export interface CourseRef {
  id: string;
  code: string;
  academicYearId: string;
  programId: string;
}

export function relation(viewer: Viewer, course: CourseRef): Relation {
  const staff = viewer.dbRole === "ENSEIGNANT" && (viewer.staffCourseIds.includes(course.id) || viewer.staffCodes.includes(course.code));
  if (staff) return "equipe";
  if (viewer.enrollments.some((e) => e.academicYearId === course.academicYearId && e.programId === course.programId)) return "inscrit";
  return "autre";
}

/** Édition : intervenant de CETTE matière (cette année), version non archivée (COU-CA-14). */
export function canManage(viewer: Viewer, course: CourseRef, status: VersionStatus): boolean {
  if (status === "ARCHIVEE") return false;
  return viewer.dbRole === "ENSEIGNANT" && viewer.staffCourseIds.includes(course.id);
}

/** Lecture d'un espace : les non-membres de l'équipe ne voient jamais une version à venir. */
export function canReadSpace(viewer: Viewer, course: CourseRef, status: VersionStatus): boolean {
  const rel = relation(viewer, course);
  if (rel === "equipe") return true;
  if (status === "A_VENIR") return false;
  // Une archive reste lisible par les étudiants de l’année concernée seulement.
  if (status === "ARCHIVEE" && viewer.dbRole === "ETUDIANT") return rel === "inscrit";
  return true;
}

export interface PageRef {
  published: boolean;
  visibility: PageVisibility;
}

/** Lecture d'une page. L'équipe lit tout ; les autres, uniquement le publié dont la visibilité les concerne. */
export function canReadPage(viewer: Viewer, course: CourseRef, status: VersionStatus, page: PageRef): boolean {
  if (!canReadSpace(viewer, course, status)) return false;
  const rel = relation(viewer, course);
  if (rel === "equipe") return true;
  if (!page.published) return false;
  if (page.visibility === "ORGANISATION") return true;
  if (page.visibility === "INSCRITS") return rel === "inscrit";
  return false;
}
