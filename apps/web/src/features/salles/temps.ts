/** Dates et heures de l'établissement : tout est calculé en heure de Paris, stocké en UTC. */
export const FUSEAU = "Europe/Paris";

const parties = new Intl.DateTimeFormat("en-GB", {
  timeZone: FUSEAU,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function decomposer(instant: number) {
  const p = Object.fromEntries(parties.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute) };
}

/** Écart (ms) entre l'heure murale de Paris et UTC à cet instant. */
function ecartParis(instant: number): number {
  const p = decomposer(instant);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(instant / 60000) * 60000;
}

const reDate = /^(\d{4})-(\d{2})-(\d{2})$/;
const reHeure = /^(\d{2}):(\d{2})$/;

/** « 2026-10-08 » + « 17:30 » (heure de Paris) vers l'instant correspondant ; null si invalide. */
export function parisVersUtc(date: string, heure: string): Date | null {
  const d = reDate.exec(date);
  const h = reHeure.exec(heure);
  if (!d || !h) return null;
  const [y, m, j] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm] = [Number(h[1]), Number(h[2])];
  if (m < 1 || m > 12 || j < 1 || j > 31 || hh > 23 || mm > 59) return null;
  const naif = Date.UTC(y, m - 1, j, hh, mm);
  const verif = new Date(naif);
  if (verif.getUTCMonth() !== m - 1) return null;
  let instant = naif - ecartParis(naif);
  instant = naif - ecartParis(instant);
  return new Date(instant);
}

/** Date calendaire de Paris (AAAA-MM-JJ) d'un instant. */
export function dateParis(instant: Date): string {
  const p = decomposer(instant.getTime());
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Minutes depuis minuit (heure de Paris). */
export function minutesParis(instant: Date): number {
  const p = decomposer(instant.getTime());
  return p.h * 60 + p.mi;
}

/** Jour de la semaine de Paris : 1 (lundi) à 7 (dimanche). */
export function jourSemaineParis(instant: Date): number {
  const [y, m, d] = dateParis(instant).split("-").map(Number) as [number, number, number];
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

export function ajouterJours(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Lundi de la semaine contenant la date. */
export function lundiDe(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return ajouterJours(date, -((js + 6) % 7));
}

export function dateValide(date: string | undefined): date is string {
  return !!date && parisVersUtc(date, "12:00") !== null;
}

/** Dates d'une série hebdomadaire (première incluse), au plus `max` occurrences. */
export function serieHebdomadaire(premiere: string, jusquau: string, max = 20): string[] {
  const res: string[] = [];
  for (let d = premiere; d <= jusquau && res.length < max; d = ajouterJours(d, 7)) res.push(d);
  return res;
}

const fmtJour = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long" });
const fmtJourLong = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtHeure = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit" });

export function formaterJour(instant: Date, avecAnnee = false): string {
  return (avecAnnee ? fmtJourLong : fmtJour).format(instant);
}

/** « 8 h 00 » */
export function formaterHeure(instant: Date): string {
  return fmtHeure.format(instant).replace(":", " h ");
}

export function formaterPlage(debut: Date, fin: Date): string {
  return `${formaterHeure(debut)} à ${formaterHeure(fin)}`;
}

/** Heure de Paris au format HH:MM (valeur d'un champ d'heure). */
export function heureParis(instant: Date): string {
  const m = minutesParis(instant);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
