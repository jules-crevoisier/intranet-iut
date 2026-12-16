/** Détection de conflits de salle : fonctions pures, sans accès à la base. */

export type OrigineOccupation = "cours" | "reservation-validee" | "reservation-attente" | "blocage";

export const libellesOrigine: Record<OrigineOccupation, string> = {
  cours: "Cours (emploi du temps)",
  "reservation-validee": "Réservation validée",
  "reservation-attente": "Réservation en attente",
  blocage: "Salle bloquée",
};

export interface Occupation {
  id: string;
  salleId: string;
  debut: Date;
  fin: Date;
  origine: OrigineOccupation;
  /** Nom du cours ou objet de la réservation. */
  libelle: string;
}

export interface Creneau {
  salleId: string;
  debut: Date;
  fin: Date;
}

/** Deux intervalles semi-ouverts [début, fin[ se chevauchent ; deux créneaux qui se touchent ne sont pas en conflit. */
export function seChevauchent(a: { debut: Date; fin: Date }, b: { debut: Date; fin: Date }): boolean {
  return a.debut.getTime() < b.fin.getTime() && b.debut.getTime() < a.fin.getTime();
}

/** Un cours, une réservation validée ou un blocage empêchent la réservation ; une demande en attente la fait seulement passer en concurrence. */
export function estBloquante(origine: OrigineOccupation): boolean {
  return origine !== "reservation-attente";
}

export interface Conflit {
  occupation: Occupation;
  bloquant: boolean;
}

/** Occupations en conflit avec le créneau, dans l'ordre chronologique. */
export function trouverConflits(creneau: Creneau, occupations: readonly Occupation[]): Conflit[] {
  return occupations
    .filter((o) => o.salleId === creneau.salleId && seChevauchent(creneau, o))
    .sort((a, b) => a.debut.getTime() - b.debut.getTime())
    .map((occupation) => ({ occupation, bloquant: estBloquante(occupation.origine) }));
}

export function aConflitBloquant(creneau: Creneau, occupations: readonly Occupation[]): boolean {
  return trouverConflits(creneau, occupations).some((c) => c.bloquant);
}

export interface SalleCandidate {
  id: string;
  capacite: number;
}

/** Salles sans conflit bloquant sur le créneau, la capacité la plus proche du besoin d'abord. */
export function sallesLibres<S extends SalleCandidate>(
  salles: readonly S[],
  occupations: readonly Occupation[],
  debut: Date,
  fin: Date,
  effectif = 1,
): S[] {
  return salles
    .filter((s) => s.capacite >= effectif && !aConflitBloquant({ salleId: s.id, debut, fin }, occupations))
    .sort((a, b) => a.capacite - effectif - (b.capacite - effectif));
}

export interface ResultatSerie {
  acceptees: Creneau[];
  refusees: { creneau: Creneau; conflits: Conflit[] }[];
}

/** Série de réservations : seules les occurrences en conflit bloquant sont refusées, les autres restent acceptables. */
export function evaluerSerie(creneaux: readonly Creneau[], occupations: readonly Occupation[]): ResultatSerie {
  const res: ResultatSerie = { acceptees: [], refusees: [] };
  for (const c of creneaux) {
    const conflits = trouverConflits(c, occupations);
    if (conflits.some((x) => x.bloquant)) res.refusees.push({ creneau: c, conflits });
    else res.acceptees.push(c);
  }
  return res;
}
