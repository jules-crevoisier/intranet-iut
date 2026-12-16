/** Filtres d'état de la file d'instruction. Lus aussi depuis l'URL : /previsionnel/contraintes?etat=transmises. */
export const CONSTRAINT_STATE_FILTERS = [
  { id: "todo", label: "À instruire par le responsable" },
  { id: "chef", label: "Transmises au chef" },
  { id: "decided", label: "Déjà décidées" },
  { id: "all", label: "Toutes" },
] as const;

/** Valeurs acceptées dans l'URL (?etat=) vers l'identifiant du filtre. */
export function stateFromQuery(v: string | undefined): string | undefined {
  if (v === "a-instruire") return "todo";
  if (v === "transmises") return "chef";
  if (v === "decidees") return "decided";
  if (v === "toutes") return "all";
  return undefined;
}
