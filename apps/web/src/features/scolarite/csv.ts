/** Import de notes collées depuis un tableur : fonctions pures. */

export type StatutSaisie = "NOTE" | "ABSENT" | "ABSENT_JUSTIFIE" | "DISPENSE" | "DEFAILLANT" | "ATTENTE";

export interface LigneImport {
  ligne: number;
  /** Numéro étudiant tel que saisi. */
  numero: string;
  statut: StatutSaisie;
  valeur: number | null;
  commentaire: string;
}
export interface ErreurImport {
  ligne: number;
  message: string;
}

const STATUTS: Record<string, StatutSaisie> = {
  abs: "ABSENT",
  absent: "ABSENT",
  abj: "ABSENT_JUSTIFIE",
  "absent justifié": "ABSENT_JUSTIFIE",
  "absence justifiée": "ABSENT_JUSTIFIE",
  disp: "DISPENSE",
  dispense: "DISPENSE",
  dispensé: "DISPENSE",
  def: "DEFAILLANT",
  defaillant: "DEFAILLANT",
  défaillant: "DEFAILLANT",
  att: "ATTENTE",
  attente: "ATTENTE",
};

export function detecterSeparateur(texte: string): string {
  const premiere = texte.split(/\r?\n/).find((l) => l.trim()) ?? "";
  if (premiere.includes("\t")) return "\t";
  if (premiere.includes(";")) return ";";
  return ",";
}

/** Nombre au format français ou anglais ; null si illisible. */
export function lireNombre(s: string): number | null {
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/**
 * Colonnes attendues : numéro étudiant ; note (ou ABS, ABJ, DISP, DEF, vide = en attente) ; commentaire facultatif.
 * Une ligne d'en-tête (première cellule non numérique « numéro ») est ignorée.
 */
export function analyserImport(texte: string, bareme: number): { lignes: LigneImport[]; erreurs: ErreurImport[] } {
  const sep = detecterSeparateur(texte);
  const lignes: LigneImport[] = [];
  const erreurs: ErreurImport[] = [];
  const vus = new Set<string>();
  texte.split(/\r?\n/).forEach((brute, i) => {
    if (!brute.trim()) return;
    const [numero = "", note = "", ...reste] = brute.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const n = i + 1;
    if (i === 0 && /^(num|n°|id|étudiant|etudiant)/i.test(numero)) return;
    if (!numero) return void erreurs.push({ ligne: n, message: "Numéro étudiant manquant." });
    if (vus.has(numero)) return void erreurs.push({ ligne: n, message: `Numéro ${numero} en double.` });
    vus.add(numero);
    const commentaire = reste.join(sep === "\t" ? " " : sep).trim();
    if (note === "") return void lignes.push({ ligne: n, numero, statut: "ATTENTE", valeur: null, commentaire });
    const statut = STATUTS[note.toLowerCase()];
    if (statut) return void lignes.push({ ligne: n, numero, statut, valeur: null, commentaire });
    const valeur = lireNombre(note);
    if (valeur === null) return void erreurs.push({ ligne: n, message: `Note illisible « ${note} ».` });
    if (valeur < 0 || valeur > bareme) return void erreurs.push({ ligne: n, message: `Note ${valeur} hors barème (0 à ${bareme}).` });
    if (Math.round(valeur * 100) / 100 !== valeur) return void erreurs.push({ ligne: n, message: "Deux décimales au plus." });
    lignes.push({ ligne: n, numero, statut: "NOTE", valeur, commentaire });
  });
  return { lignes, erreurs };
}

/** Validation d'une saisie : renvoie le message d'erreur ou null. */
export function erreurNote(statut: StatutSaisie, texte: string, bareme: number): string | null {
  if (statut !== "NOTE") return null;
  if (texte.trim() === "") return "Une note est obligatoire pour le statut « Noté ».";
  const v = lireNombre(texte);
  if (v === null) return "Saisissez un nombre (par exemple 12,5).";
  if (v < 0 || v > bareme) return `La note doit être comprise entre 0 et ${bareme}.`;
  if (Math.round(v * 100) / 100 !== v) return "Deux décimales au plus.";
  return null;
}
