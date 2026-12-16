/** Calendrier académique : numérotation des semaines et contrôle des chevauchements (REF-CA-07). */

const JOUR = 86_400_000;
const utc = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Numéro de semaine civile ISO 8601. */
export function semaineCivile(d: Date): number {
  const jour = (d.getUTCDay() + 6) % 7;
  const jeudi = utc(d) + (3 - jour) * JOUR;
  const premierJanvier = Date.UTC(new Date(jeudi).getUTCFullYear(), 0, 1);
  return Math.floor((jeudi - premierJanvier) / JOUR / 7) + 1;
}

/** Semaine de formation : la semaine du début d'année est la semaine 1. */
export function semaineFormation(d: Date, debutAnnee: Date): number {
  const lundi = (x: Date) => utc(x) - ((x.getUTCDay() + 6) % 7) * JOUR;
  return Math.floor((lundi(d) - lundi(debutAnnee)) / JOUR / 7) + 1;
}

export interface Periode {
  id?: string;
  kind: string;
  title: string;
  startsOn: Date;
  endsOn: Date;
  scopeId: string | null;
  groupId: string | null;
}

/** Périodes de même type, même portée et même groupe qui se recouvrent : refus avec le nom des deux périodes. */
export function chevauchements(nouvelle: Periode, existantes: readonly Periode[]): Periode[] {
  return existantes.filter(
    (e) =>
      (nouvelle.id === undefined || e.id !== nouvelle.id) &&
      e.kind === nouvelle.kind &&
      e.scopeId === nouvelle.scopeId &&
      e.groupId === nouvelle.groupId &&
      utc(e.startsOn) <= utc(nouvelle.endsOn) &&
      utc(nouvelle.startsOn) <= utc(e.endsOn),
  );
}

export const libellesTypePeriode: Record<string, string> = {
  FERIE: "Jour férié",
  VACANCES: "Vacances",
  FERMETURE: "Fermeture",
  EXAMEN: "Examens",
  SEMAINE_ENTREPRISE: "Semaine en entreprise",
  AUTRE: "Autre",
};
