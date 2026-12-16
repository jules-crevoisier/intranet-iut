const TZ = "Europe/Paris";

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: TZ }).format(d);
}

export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: TZ }).format(d);
}

export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: TZ }).format(d);
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export const sessionKindLabels: Record<string, string> = {
  CM: "Cours magistral",
  TD: "Travaux dirigés",
  TP: "Travaux pratiques",
  PTUT: "Projet tutoré",
  EVALUATION: "Évaluation",
  SAE: "SAÉ",
  AUTRE: "Séance",
};

function parisParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour"), mi: get("minute") };
}

/** Date vers « AAAA-MM-JJThh:mm » à l'heure de Paris (valeur d'un champ date et heure). */
export function dateToParisLocal(d: Date): string {
  const p = parisParts(d);
  return `${p.y}-${p.mo}-${p.d}T${p.h}:${p.mi}`;
}

/** « AAAA-MM-JJThh:mm » lu comme une heure de Paris ; null si le format est invalide. */
export function parisLocalToDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = parisParts(new Date(guess));
    const shown = Date.UTC(Number(p.y), Number(p.mo) - 1, Number(p.d), Number(p.h), Number(p.mi));
    guess += wall - shown;
  }
  const out = new Date(guess);
  return Number.isNaN(out.getTime()) ? null : out;
}
