export const libellesType: Record<string, string> = {
  AMPHI: "Amphithéâtre",
  SALLE_TD: "Salle de TD",
  SALLE_INFO: "Salle informatique",
  LABO: "Laboratoire",
  STUDIO: "Studio",
  AUTRE: "Autre",
};

export const libellesEquipement: Record<string, string> = {
  videoprojecteur: "Vidéoprojecteur",
  sono: "Sonorisation",
  "tableau-numerique": "Tableau numérique",
  "postes-pc": "Postes PC",
  "postes-mac": "Postes Mac",
  "fond-vert": "Fond vert",
  eclairage: "Éclairage de studio",
  regie: "Régie",
  "cabine-son": "Cabine son",
  mixage: "Table de mixage",
  "baies-reseau": "Baies réseau",
};

export function libelleEquipement(code: string): string {
  return libellesEquipement[code] ?? code;
}

export const libellesStatutReservation: Record<string, string> = {
  DEMANDEE: "En attente",
  CONFIRMEE: "Validée",
  REFUSEE: "Refusée",
  ANNULEE: "Annulée",
};

export const tonsStatutReservation: Record<string, "warning" | "success" | "danger" | "neutral"> = {
  DEMANDEE: "warning",
  CONFIRMEE: "success",
  REFUSEE: "danger",
  ANNULEE: "neutral",
};

export const libellesBlocage: Record<string, string> = {
  TRAVAUX: "Travaux",
  MAINTENANCE: "Maintenance",
  EVENEMENT: "Événement de l’établissement",
  AUTRE: "Autre indisponibilité",
};

export const libellesModeReservation: Record<string, string> = {
  AUTOMATIQUE: "Validation automatique",
  MANUELLE: "Validation par un responsable",
  INTERDITE: "Réservation interdite",
};
