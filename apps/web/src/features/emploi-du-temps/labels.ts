import type { Tone } from "@/ui";

export const kindLabels: Record<string, string> = {
  CM: "CM (cours magistral)",
  TD: "TD (travaux dirigés)",
  TP: "TP (travaux pratiques)",
  PTUT: "Projet tutoré",
  EVALUATION: "Évaluation",
  SAE: "SAÉ (situation d’apprentissage et d’évaluation)",
  AUTRE: "Autre",
};

export const kindShort: Record<string, string> = {
  CM: "CM",
  TD: "TD",
  TP: "TP",
  PTUT: "Projet",
  EVALUATION: "Évaluation",
  SAE: "SAÉ",
  AUTRE: "Autre",
};

export const sessionKinds = ["CM", "TD", "TP", "PTUT", "EVALUATION", "SAE", "AUTRE"] as const;

export const draftStatusLabels: Record<string, string> = {
  EN_ATTENTE: "En file d’attente",
  EN_CALCUL: "Calcul en cours",
  CALCULE: "Calculé, à vérifier",
  VERIFIE: "Vérifié, prêt à publier",
  PUBLIE: "Publié",
  ARCHIVE: "Archivé ou rejeté",
  ECHEC: "Échec du calcul",
};

export const draftStatusTones: Record<string, Tone> = {
  EN_ATTENTE: "neutral",
  EN_CALCUL: "info",
  CALCULE: "warning",
  VERIFIE: "success",
  PUBLIE: "success",
  ARCHIVE: "neutral",
  ECHEC: "danger",
};

export const changeKindLabels: Record<string, string> = {
  CREATION: "Création",
  DEPLACEMENT: "Déplacement",
  CHANGEMENT_SALLE: "Changement de salle",
  CHANGEMENT_ENSEIGNANT: "Changement d’enseignant",
  ANNULATION: "Annulation",
  MODIFICATION: "Modification",
};

export const roomTypeLabels: Record<string, string> = {
  AMPHI: "Amphithéâtre",
  SALLE_TD: "Salle de TD",
  SALLE_INFO: "Salle informatique",
  LABO: "Laboratoire",
  STUDIO: "Studio",
  AUTRE: "Autre",
};

export const generationModes = [
  { id: "pondere", label: "Somme pondérée des contraintes souples" },
  { id: "lexicographique", label: "Paliers de priorité" },
] as const;

export const generationProfiles = [
  { id: "rapide", label: "Rapide (1 minute)", seconds: 60 },
  { id: "equilibre", label: "Équilibré (5 minutes)", seconds: 300 },
  { id: "approfondi", label: "Approfondi (30 minutes)", seconds: 1800 },
] as const;

/** Indicateurs de qualité d'un brouillon (clés du service de calcul et des données de démonstration). */
export const indicatorLabels: Record<string, { label: string; percent?: boolean }> = {
  seances: { label: "Séances à placer" },
  seances_placees: { label: "Séances placées" },
  taux_placement: { label: "Taux de placement", percent: true },
  placedRatio: { label: "Taux de placement", percent: true },
  trous_total_groupes: { label: "Trous dans la journée des groupes (créneaux vides)" },
  trous_total_enseignants: { label: "Trous dans la journée des enseignants (créneaux vides)" },
  averageGapMinutes: { label: "Trou moyen (minutes)" },
  amplitude_moyenne_groupes: { label: "Amplitude moyenne d’une journée de groupe (créneaux)" },
  amplitude_max_groupes: { label: "Journée de groupe la plus longue (créneaux)" },
  charge_hebdo_max_enseignant: { label: "Charge hebdomadaire maximale d’un enseignant (créneaux)" },
  charge_hebdo_max_groupe: { label: "Charge hebdomadaire maximale d’un groupe (créneaux)" },
  seances_premier_creneau: { label: "Séances au premier créneau de la journée" },
  seances_dernier_creneau: { label: "Séances au dernier créneau de la journée" },
  salles_utilisees: { label: "Salles utilisées" },
  surdimensionnement_total: { label: "Places inutilisées dans les salles" },
  score: { label: "Score global" },
  tempsCalculS: { label: "Temps de calcul (secondes)" },
};

export function formatIndicator(key: string, value: number): string {
  const meta = indicatorLabels[key];
  if (meta?.percent) return `${Math.round(value * 100)} %`;
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(".", ",");
}

/** « Salle B101 » : n’ajoute le mot « Salle » que si le nom ne le porte pas déjà. */
export function roomLabel(name: string): string {
  return /^salle\b/i.test(name.trim()) ? name.trim() : `Salle ${name.trim()}`;
}
