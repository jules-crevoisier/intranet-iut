/** Absences, retards, délais : fonctions pures. */

export type TypeAbsence = "ABSENCE" | "RETARD";

/** Un retard est une absence plus courte que la séance (pas de champ dédié en base). */
export function typeAbsence(debut: Date, fin: Date, debutSeance: Date | null, finSeance: Date | null): TypeAbsence {
  if (!debutSeance || !finSeance) return "ABSENCE";
  const duree = fin.getTime() - debut.getTime();
  const dureeSeance = finSeance.getTime() - debutSeance.getTime();
  return duree > 0 && duree < dureeSeance ? "RETARD" : "ABSENCE";
}

export function dureeHeures(debut: Date, fin: Date): number {
  return Math.max(0, Math.round(((fin.getTime() - debut.getTime()) / 3_600_000) * 100) / 100);
}

export function dureeMinutes(debut: Date, fin: Date): number {
  return Math.max(0, Math.round((fin.getTime() - debut.getTime()) / 60_000));
}

export interface LigneCompteur {
  statut: "NON_JUSTIFIEE" | "EN_ATTENTE" | "JUSTIFIEE";
  heures: number;
  type: TypeAbsence;
  minutes: number;
}

export function compteurs(lignes: LigneCompteur[], retardEquivalentMin: number) {
  let nonJustifiees = 0;
  let enAttente = 0;
  let justifiees = 0;
  for (const l of lignes) {
    // Un retard compte comme absence seulement s'il atteint la durée d'équivalence (0 = jamais).
    const compte = l.type === "ABSENCE" || (retardEquivalentMin > 0 && l.minutes >= retardEquivalentMin);
    if (!compte) continue;
    if (l.statut === "NON_JUSTIFIEE") nonJustifiees += l.heures;
    else if (l.statut === "EN_ATTENTE") enAttente += l.heures;
    else justifiees += l.heures;
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { nonJustifiees: r(nonJustifiees), enAttente: r(enAttente), justifiees: r(justifiees) };
}

/** Date limite de dépôt : fin de la journée de l'absence + délai. */
export function dateLimiteDepot(finAbsence: Date, delaiJours: number): Date {
  const d = new Date(finAbsence);
  d.setHours(23, 59, 59, 999);
  d.setDate(d.getDate() + delaiJours);
  return d;
}

export function depotEnRetard(finAbsence: Date, delaiJours: number, maintenant: Date): boolean {
  return maintenant.getTime() > dateLimiteDepot(finAbsence, delaiJours).getTime();
}

/** Contrôle d'une pièce jointe : PDF, JPEG, PNG, 5 Mo. */
export const TAILLE_MAX_PIECE = 5 * 1024 * 1024;
export const TYPES_PIECE = ["application/pdf", "image/jpeg", "image/png"];

export function erreurPiece(nom: string, taille: number, type: string): string | null {
  if (!TYPES_PIECE.includes(type)) return `Format refusé pour « ${nom} » : joignez un PDF, un JPEG ou un PNG.`;
  if (taille > TAILLE_MAX_PIECE) return `« ${nom} » pèse ${(taille / 1024 / 1024).toFixed(1).replace(".", ",")} Mo : la limite est de 5 Mo.`;
  if (taille <= 0) return `« ${nom} » est vide.`;
  return null;
}

/** Clé de stockage simulée : aucun fichier n'est réellement envoyé. */
export function cleStockage(organizationId: string, dossierId: string, nom: string): string {
  const propre = nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(0, 60);
  return `justificatifs/${organizationId}/${dossierId}/${propre || "piece"}`;
}

/** Un retard déclaré ne peut pas dépasser la durée de la séance. */
export function erreurRetard(minutes: number, dureeSeanceMin: number): string | null {
  if (!Number.isInteger(minutes) || minutes < 1) return "Le retard doit être d’au moins 1 minute.";
  if (minutes > dureeSeanceMin) return `Le retard ne peut pas dépasser la durée de la séance (${dureeSeanceMin} min).`;
  return null;
}

/** Fenêtre de correction d'un appel clos : 48 h pour l'enseignant, ensuite le secrétariat. */
export function appelModifiable(closLe: Date | null, maintenant: Date, estSecretariat: boolean): boolean {
  if (!closLe || estSecretariat) return true;
  return maintenant.getTime() - closLe.getTime() <= 48 * 3_600_000;
}
