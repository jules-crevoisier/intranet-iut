import { jourSemaineParis, minutesParis, parisVersUtc } from "./temps";

/** Règles par défaut en attendant les règles de partage paramétrables (écran 9 de la spécification). */
export const REGLES_PAR_DEFAUT = {
  ouvertureMinutes: 7 * 60,
  fermetureMinutes: 20 * 60,
  dureeMaxMinutes: 8 * 60,
  occurrencesMax: 20,
  objetMin: 5,
  objetMax: 200,
} as const;

export interface DemandeBrute {
  date: string;
  debut: string;
  fin: string;
  objet: string;
  effectif: number;
  repeterJusquau?: string;
}

export interface DemandeValidee {
  debut: Date;
  fin: Date;
  objet: string;
  effectif: number;
}

export function validerDemande(
  d: DemandeBrute,
  salle: { capacite: number },
  maintenant: Date,
): { erreurs: string[]; demande?: DemandeValidee } {
  const erreurs: string[] = [];
  const r = REGLES_PAR_DEFAUT;
  const debut = parisVersUtc(d.date, d.debut);
  const fin = parisVersUtc(d.date, d.fin);
  if (!debut) erreurs.push("La date ou l’heure de début n’est pas valide.");
  if (!fin) erreurs.push("L’heure de fin n’est pas valide.");
  const objet = d.objet.trim();
  if (objet.length < r.objetMin || objet.length > r.objetMax) erreurs.push(`L’objet doit comporter entre ${r.objetMin} et ${r.objetMax} caractères.`);
  if (!Number.isInteger(d.effectif) || d.effectif < 1) erreurs.push("L’effectif attendu doit être un nombre entier d’au moins 1.");
  else if (d.effectif > salle.capacite) erreurs.push(`L’effectif attendu (${d.effectif}) dépasse la capacité de la salle (${salle.capacite} places).`);
  if (debut && fin) {
    if (fin.getTime() <= debut.getTime()) erreurs.push("L’heure de fin doit être postérieure à l’heure de début.");
    else {
      const duree = (fin.getTime() - debut.getTime()) / 60000;
      if (duree > r.dureeMaxMinutes) erreurs.push(`La durée maximale d’une réservation est de ${r.dureeMaxMinutes / 60} heures.`);
      if (minutesParis(debut) < r.ouvertureMinutes || minutesParis(fin) > r.fermetureMinutes)
        erreurs.push("La réservation doit rester dans les horaires d’ouverture (de 7 h à 20 h).");
    }
    if (jourSemaineParis(debut) === 7) erreurs.push("Les salles sont fermées le dimanche.");
    if (debut.getTime() <= maintenant.getTime()) erreurs.push("Le créneau demandé est déjà commencé ou passé.");
  }
  if (d.repeterJusquau && d.repeterJusquau < d.date) erreurs.push("La date de fin de répétition doit suivre la date de la première séance.");
  if (erreurs.length > 0 || !debut || !fin) return { erreurs };
  return { erreurs, demande: { debut, fin, objet, effectif: d.effectif } };
}

export type ModeValidation = "automatique" | "manuelle";

/**
 * Règle de validation par défaut : validation automatique pour le gestionnaire, le responsable EDT, l'administrateur,
 * et pour une salle (hors amphithéâtre) dont le département propriétaire est celui du demandeur ou qui n'a pas de propriétaire.
 * Sinon, le gestionnaire valide (salle d'un autre département, amphithéâtre).
 */
export function modeValidation(p: {
  role: string;
  typeSalle: string;
  departementProprietaire: string | null;
  departementsDemandeur: readonly string[];
}): ModeValidation {
  if (["gestionnaire", "responsable-edt", "administrateur"].includes(p.role)) return "automatique";
  if (p.typeSalle === "AMPHI") return "manuelle";
  if (!p.departementProprietaire) return "automatique";
  return p.departementsDemandeur.includes(p.departementProprietaire) ? "automatique" : "manuelle";
}

export function peutReserver(role: string): boolean {
  return role !== "etudiant";
}

export function peutValider(role: string): boolean {
  return role === "gestionnaire" || role === "administrateur" || role === "responsable-edt";
}
