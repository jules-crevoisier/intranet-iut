/** Examens, aménagements et rattrapages : fonctions pures. */

/** Durée majorée d'un tiers (tiers-temps), arrondie à la minute supérieure. */
export function dureeTiersTemps(minutes: number): number {
  return Math.ceil((minutes * 4) / 3);
}

export function aTiersTemps(accommodations: string[]): boolean {
  return accommodations.some((a) => /tiers[\s_-]?temps/i.test(a));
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
  statutNote: "NOTE" | "ABSENT" | "DISPENSE" | "DEFAILLANT" | null;
  absenceJustifiee: boolean;
}): { recevable: boolean; refusAutomatique: boolean; message: string } {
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
