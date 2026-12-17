/** Examens, aménagements et rattrapages : fonctions pures. */

export type TypeAmenagement = "TIERS_TEMPS" | "PRENEUR_NOTES" | "SALLE_ISOLEE" | "AMENAGEMENT_HORAIRE" | "AUTRE";

/** Aménagement d'études d'une inscription (modèle Accommodation) : aucun détail médical. */
export interface Amenagement {
  kind: TypeAmenagement;
  /** Majoration de temps du tiers-temps : 0,33 = un tiers de temps en plus. */
  extraTimeRatio: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
}

/** Aménagements en vigueur à une date (bornes incluses, absence de borne = illimité). */
export function amenagementsValides(liste: Amenagement[], date: Date): Amenagement[] {
  const jour = date.toISOString().slice(0, 10);
  return liste.filter((a) => (!a.validFrom || a.validFrom.toISOString().slice(0, 10) <= jour) && (!a.validUntil || a.validUntil.toISOString().slice(0, 10) >= jour));
}

export function aTiersTemps(liste: Amenagement[], date: Date = new Date()): boolean {
  return amenagementsValides(liste, date).some((a) => a.kind === "TIERS_TEMPS");
}

/** Plus forte majoration de temps en vigueur (0,33 par défaut si le ratio n'est pas renseigné), ou null. */
export function majorationTemps(liste: Amenagement[], date: Date = new Date()): number | null {
  const tt = amenagementsValides(liste, date).filter((a) => a.kind === "TIERS_TEMPS");
  if (!tt.length) return null;
  return Math.max(...tt.map((a) => a.extraTimeRatio ?? 1 / 3));
}

/** Durée majorée (tiers-temps), arrondie à la minute supérieure. */
export function dureeMajoree(minutes: number, ratio: number = 1 / 3): number {
  return Math.ceil(minutes * (1 + ratio) - 1e-9);
}

/** Interprète « AAAA-MM-JJTHH:MM » (heure de Paris) comme un instant. */
export function dateParis(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const naif = Date.UTC(y, mo - 1, d, h, mi);
  const format = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const decalage = (t: number) => {
    const p = Object.fromEntries(format.formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!) - t;
  };
  const t = naif - decalage(naif);
  const date = new Date(naif - decalage(t));
  return Number.isNaN(date.getTime()) ? null : date;
}

export interface EpreuveCalendrier {
  id: string;
  titre: string;
  /** Date calendaire AAAA-MM-JJ. */
  date: string;
  /** Groupes concernés ; vide = toute la promotion du parcours. */
  groupeIds: string[];
  programmeId: string;
}

export interface Conflit {
  date: string;
  epreuves: [string, string];
}

/** Deux épreuves le même jour pour un même public (promotion entière ou groupe commun). */
export function detecterConflits(epreuves: EpreuveCalendrier[]): Conflit[] {
  const out: Conflit[] = [];
  for (let i = 0; i < epreuves.length; i++)
    for (let j = i + 1; j < epreuves.length; j++) {
      const a = epreuves[i]!;
      const b = epreuves[j]!;
      if (a.date !== b.date || a.programmeId !== b.programmeId) continue;
      const commun = a.groupeIds.length === 0 || b.groupeIds.length === 0 || a.groupeIds.some((g) => b.groupeIds.includes(g));
      if (commun) out.push({ date: a.date, epreuves: [a.titre, b.titre] });
    }
  return out;
}

/** Demande de rattrapage recevable ? Une absence non justifiée à l'évaluation entraîne un refus avec voie de recours. */
export function rattrapageRecevable(args: {
  statutNote: "NOTE" | "ABSENT" | "ABSENT_JUSTIFIE" | "DISPENSE" | "DEFAILLANT" | null;
  absenceJustifiee: boolean;
}): { recevable: boolean; refusAutomatique: boolean; message: string } {
  if (args.statutNote === "ABSENT_JUSTIFIE") return { recevable: true, refusAutomatique: false, message: "Demande recevable." };
  if (args.statutNote !== "ABSENT" && args.statutNote !== "DEFAILLANT")
    return { recevable: false, refusAutomatique: false, message: "Un rattrapage ne se demande que pour une évaluation manquée." };
  if (!args.absenceJustifiee)
    return {
      recevable: false,
      refusAutomatique: true,
      message: "Absence non justifiée : la demande est refusée. Déposez un justificatif ou saisissez le secrétariat pour un recours.",
    };
  return { recevable: true, refusAutomatique: false, message: "Demande recevable." };
}
