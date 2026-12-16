/** Documents officiels : types, numérotation et contenu figé à l'émission (fonctions pures). */
export const TYPES_DOCUMENT = [
  { id: "ATTESTATION_SCOLARITE", label: "Attestation de scolarité", prefixe: "ATT" },
  { id: "RELEVE_NOTES", label: "Relevé de notes", prefixe: "REL" },
] as const;

export type TypeDocument = (typeof TYPES_DOCUMENT)[number]["id"];

export const estTypeDocument = (v: string): v is TypeDocument => TYPES_DOCUMENT.some((t) => t.id === v);
export const libelleDocument = (id: string) => TYPES_DOCUMENT.find((t) => t.id === id)?.label ?? id;

/** Numéro lisible : préfixe, année civile, rang sur quatre chiffres (ATT-2026-0007). */
export function numeroDocument(kind: TypeDocument, annee: number, rang: number): string {
  const prefixe = TYPES_DOCUMENT.find((t) => t.id === kind)!.prefixe;
  return `${prefixe}-${annee}-${String(Math.max(1, Math.trunc(rang))).padStart(4, "0")}`;
}

export interface LigneReleve {
  ue: string;
  moyenne: number | null;
  credits: number;
  etat: string;
  provisoire: boolean;
}

export interface ContenuAttestation {
  type: "ATTESTATION_SCOLARITE";
  etudiant: string;
  formation: string;
  anneeUniversitaire: string;
  regime: string;
}

export interface ContenuReleve {
  type: "RELEVE_NOTES";
  etudiant: string;
  formation: string;
  anneeUniversitaire: string;
  semestre: string;
  lignes: LigneReleve[];
  moyenne: number | null;
  creditsAcquis: number;
  decision: string | null;
  /** Vrai tant que le jury n'a pas publié ses résultats ou que des notes manquent. */
  provisoire: boolean;
}

export type ContenuDocument = ContenuAttestation | ContenuReleve;

/** Relit un contenu figé en base ; renvoie null s'il n'a pas la forme attendue. */
export function lireContenu(valeur: unknown): ContenuDocument | null {
  if (!valeur || typeof valeur !== "object") return null;
  const v = valeur as Record<string, unknown>;
  if (v.type === "ATTESTATION_SCOLARITE" && typeof v.etudiant === "string") return v as unknown as ContenuAttestation;
  if (v.type === "RELEVE_NOTES" && Array.isArray(v.lignes) && typeof v.etudiant === "string") return v as unknown as ContenuReleve;
  return null;
}
