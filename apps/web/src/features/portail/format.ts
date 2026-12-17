/** Fonctions pures du portail (annonces, agenda, liens) : testables sans base ni serveur. */
import { parisParts, addDays, ymdToUtc } from "@/features/emploi-du-temps/dates";

const jourMois = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long" });
const jourMoisAnnee = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });

/** « 12 décembre », avec l'année quand elle diffère de l'année de référence. */
function jourCourt(ymd: string, anneeRef?: string): string {
  const d = ymdToUtc(ymd);
  return (anneeRef && ymd.slice(0, 4) !== anneeRef ? jourMoisAnnee : jourMois).format(d);
}

/** Extrait d'un texte en paragraphes : ~max caractères, coupé au mot, suivi de « … » s'il est tronqué. */
export function extrait(corps: string, max = 180): string {
  const plat = corps.replace(/\s+/g, " ").trim();
  if (plat.length <= max) return plat;
  const coupe = plat.slice(0, max + 1);
  const dernierEspace = coupe.lastIndexOf(" ");
  const base = (dernierEspace > max * 0.5 ? coupe.slice(0, dernierEspace) : plat.slice(0, max)).replace(/[\s,;:.!?–-]+$/u, "");
  return `${base}…`;
}

/** Paragraphes d'une annonce : séparés par une ligne vide. */
export function paragraphes(corps: string): string[] {
  return corps
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter(Boolean);
}

/** « aujourd’hui », « hier » ou « 12 décembre » (avec l'année si ce n'est pas l'année en cours). */
export function libelleDatePublication(publiee: Date, maintenant: Date = new Date()): string {
  const jour = parisParts(publiee).ymd;
  const auj = parisParts(maintenant).ymd;
  if (jour === auj) return "aujourd’hui";
  if (jour === addDays(auj, -1)) return "hier";
  return jourCourt(jour, auj.slice(0, 4));
}

/** « 11 novembre » ou « du 19 décembre au 4 janvier » (l'année est ajoutée quand elle change en cours de période). */
export function libellePeriode(debut: Date, fin: Date, maintenant: Date = new Date()): string {
  const a = debut.toISOString().slice(0, 10);
  const b = fin.toISOString().slice(0, 10);
  const annee = parisParts(maintenant).ymd.slice(0, 4);
  if (a === b) return jourCourt(a, annee);
  // L'année n'apparaît que sur la date de fin, quand elle change en cours de période ou diffère de l'année courante.
  const avecAnnee = a.slice(0, 4) !== b.slice(0, 4) || b.slice(0, 4) !== annee;
  return `du ${jourCourt(a)} au ${avecAnnee ? jourMoisAnnee.format(ymdToUtc(b)) : jourCourt(b)}`;
}

/** Lien externe : adresse absolue vers un autre site que le portail. */
export function estExterne(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(url) || url.startsWith("//") || url.startsWith("mailto:") || url.startsWith("tel:");
}

/** Adresse acceptée pour un lien rapide : http(s), mailto, ou chemin interne commençant par « / ». */
export function urlValide(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return !/\s/.test(url);
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(url)) return true;
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname;
  } catch {
    return false;
  }
}
