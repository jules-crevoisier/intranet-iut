import { formatDayLong, parisParts } from "@/features/emploi-du-temps/dates";

/** Date d'un instant à Paris : « jeudi 10 décembre 2026 » pour l'affichage, « 2026-12-10 » pour un champ de saisie. */
export function ymdDe(instant: Date, brut = false): string {
  const ymd = parisParts(instant).ymd;
  return brut ? ymd : formatDayLong(ymd, true);
}
