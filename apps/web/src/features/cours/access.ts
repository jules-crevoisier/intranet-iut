/**
 * Règles d'accès aux cours (spec 03), version pure et testable.
 * Les requêtes (queries.ts) appliquent les mêmes règles côté base ; ce fichier sert de référence
 * pour une page isolée.
 */

export type PageVisibility = "ENSEIGNANTS" | "INSCRITS" | "ORGANISATION" | "DEPARTEMENTS" | "GROUPES";

export const visibilityLabels: Record<PageVisibility, string> = {
  ENSEIGNANTS: "Équipe pédagogique",
  INSCRITS: "Étudiants inscrits à la matière",
  ORGANISATION: "Tout l’établissement",
  DEPARTEMENTS: "Départements choisis",
  GROUPES: "Groupes choisis",
};

/** Statut d'une version annuelle de cours : champ CourseSpace.status. */
export type VersionStatus = "ACTIVE" | "ARCHIVEE" | "A_VENIR";

export const versionLabels: Record<VersionStatus, string> = {
  ACTIVE: "Version active",
  ARCHIVEE: "Archivée",
  A_VENIR: "À venir (brouillon)",
};

/**
 * Relation de l'utilisateur avec un cours donné.
 * « pilotage » : chef de département ou responsable de formation du département de la matière.
 */
export type Relation = "equipe" | "pilotage" | "inscrit" | "autre";

/** L'équipe et le pilotage voient les brouillons, les versions à venir et les archives. */
export const seesDrafts = (rel: Relation) => rel === "equipe" || rel === "pilotage";

export interface Viewer {
  userId: string;
  dbRole: string;
  /** Département de rattachement (nœud de l'organisation) : sert au pilotage et aux publics « départements ». */
  scopeId: string;
  /** Matières dont l'utilisateur est intervenant (toutes années). */
  staffCourseIds: string[];
  /** Codes de ces matières : l'équipe lit les archives des autres années. */
  staffCodes: string[];
  /** Inscriptions : (année, parcours). */
  enrollments: { academicYearId: string; programId: string }[];
  /** Départements dont l'utilisateur fait partie (rattachement, parcours des inscriptions). */
  departmentIds: string[];
  /** Groupes de TD/TP/promotion de l'utilisateur. */
  groupIds: string[];
}

export interface CourseRef {
  id: string;
  code: string;
  departmentId: string;
  academicYearId: string;
  programId: string;
}

const PILOT_ROLES = ["CHEF_DEPARTEMENT", "RESPONSABLE_FORMATION"];

export function relation(viewer: Viewer, course: CourseRef): Relation {
  const staff = viewer.dbRole === "ENSEIGNANT" && (viewer.staffCourseIds.includes(course.id) || viewer.staffCodes.includes(course.code));
  if (staff) return "equipe";
  if (PILOT_ROLES.includes(viewer.dbRole) && viewer.scopeId === course.departmentId) return "pilotage";
  if (viewer.enrollments.some((e) => e.academicYearId === course.academicYearId && e.programId === course.programId)) return "inscrit";
  return "autre";
}

/** Édition : intervenant de CETTE matière ou pilotage du département, version non archivée (COU-CA-14). */
export function canManage(viewer: Viewer, course: CourseRef, status: VersionStatus): boolean {
  if (status === "ARCHIVEE") return false;
  if (viewer.dbRole === "ENSEIGNANT") return viewer.staffCourseIds.includes(course.id);
  return relation(viewer, course) === "pilotage";
}

/** Lecture d'un espace : les non-membres de l'équipe ne voient jamais une version à venir. */
export function canReadSpace(viewer: Viewer, course: CourseRef, status: VersionStatus): boolean {
  const rel = relation(viewer, course);
  if (seesDrafts(rel)) return true;
  if (status === "A_VENIR") return false;
  // Une archive reste lisible par les étudiants de l’année concernée seulement.
  if (status === "ARCHIVEE" && viewer.dbRole === "ETUDIANT") return rel === "inscrit";
  return true;
}

export interface PageRef {
  published: boolean;
  /** Publication programmée : tant que la date n'est pas atteinte, la page reste invisible des lecteurs. */
  publishAt?: Date | null;
  visibility: PageVisibility;
  audienceDepartmentIds?: string[];
  audienceGroupIds?: string[];
}

/** Page publiée et dont la date de publication programmée est atteinte. */
export function isLive(page: Pick<PageRef, "published" | "publishAt">, now: Date): boolean {
  return page.published && (!page.publishAt || page.publishAt.getTime() <= now.getTime());
}

/** Lecture d'une page. L'équipe lit tout ; les autres, uniquement le publié dont la visibilité les concerne. */
export function canReadPage(viewer: Viewer, course: CourseRef, status: VersionStatus, page: PageRef, now: Date = new Date()): boolean {
  if (!canReadSpace(viewer, course, status)) return false;
  const rel = relation(viewer, course);
  if (seesDrafts(rel)) return true;
  if (!isLive(page, now)) return false;
  switch (page.visibility) {
    case "ORGANISATION":
      return true;
    case "INSCRITS":
      return rel === "inscrit";
    case "DEPARTEMENTS":
      return (page.audienceDepartmentIds ?? []).some((d) => viewer.departmentIds.includes(d));
    case "GROUPES":
      return (page.audienceGroupIds ?? []).some((g) => viewer.groupIds.includes(g));
    default:
      return false;
  }
}

/** Libellé de l'état de publication pour l'équipe. */
export function publicationLabel(page: Pick<PageRef, "published" | "publishAt">, now: Date): "brouillon" | "programmee" | "publiee" {
  if (!page.published) return "brouillon";
  return isLive(page, now) ? "publiee" : "programmee";
}
