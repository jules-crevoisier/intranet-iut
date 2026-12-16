/**
 * Le modèle Loan n'a qu'un champ texte « projectReason » : le type de projet y est encodé en préfixe
 * (« SAE|Tournage du court-métrage »). Voir le rapport : un champ dédié serait préférable.
 */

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

export function encodeProject(kind: ProjectKind, motif: string): string {
  return `${kind}|${motif.trim()}`;
}

export function decodeProject(raw: string): { kind: ProjectKind | null; motif: string } {
  const i = raw.indexOf("|");
  if (i > 0) {
    const head = raw.slice(0, i);
    if (isProjectKind(head)) return { kind: head, motif: raw.slice(i + 1) };
  }
  return { kind: null, motif: raw };
}

/** Texte lisible d'un projet, ancien format compris. */
export function describeProject(raw: string): string {
  const { kind, motif } = decodeProject(raw);
  if (!kind) return motif;
  return motif ? `${projectLabel(kind)} : ${motif}` : projectLabel(kind);
}

/** Erreur de saisie du projet, ou null. */
export function validateProject(kind: string, motif: string): string | null {
  if (!isProjectKind(kind)) return "Choisissez le projet concerné.";
  if (motif.length > MOTIF_MAX) return `Le motif ne doit pas dépasser ${MOTIF_MAX} caractères.`;
  if (kind === "ASSO" && motif.trim().length < 3) return "Le motif est obligatoire pour un emprunt d'association.";
  return null;
}
