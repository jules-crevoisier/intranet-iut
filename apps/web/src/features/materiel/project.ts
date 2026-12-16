/** Type de projet d'un emprunt (champ Loan.projectKind) et motif libre (Loan.projectReason). */

export const PROJECT_KINDS = [
  { id: "COURS", label: "Cours" },
  { id: "SAE", label: "SAÉ" },
  { id: "PERSO", label: "Projet personnel" },
  { id: "ASSO", label: "Association" },
] as const;

export type ProjectKind = (typeof PROJECT_KINDS)[number]["id"];

export const MOTIF_MAX = 500;

export function isProjectKind(v: string): v is ProjectKind {
  return PROJECT_KINDS.some((k) => k.id === v);
}

export function projectLabel(kind: ProjectKind): string {
  return PROJECT_KINDS.find((k) => k.id === kind)?.label ?? kind;
}

/** Texte lisible d'un projet : type et motif. */
export function describeProject(kind: string | null | undefined, motif: string): string {
  const label = kind && isProjectKind(kind) ? projectLabel(kind) : null;
  if (!label) return motif;
  return motif ? `${label} : ${motif}` : label;
}

/** Erreur de saisie du projet, ou null. */
export function validateProject(kind: string, motif: string): string | null {
  if (!isProjectKind(kind)) return "Choisissez le projet concerné.";
  if (motif.length > MOTIF_MAX) return `Le motif ne doit pas dépasser ${MOTIF_MAX} caractères.`;
  if (kind === "ASSO" && motif.trim().length < 3) return "Le motif est obligatoire pour un emprunt d'association.";
  return null;
}
