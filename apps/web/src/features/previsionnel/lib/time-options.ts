import { fmtMinutes } from "./labels";

/** Heures de la journée par pas de 15 minutes, de 7 h à 20 h : sélecteurs utilisables au clavier. */
export function timeOptions(from = 7 * 60, to = 20 * 60, step = 15): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  for (let m = from; m <= to; m += step) out.push({ id: String(m), label: fmtMinutes(m) });
  return out;
}
