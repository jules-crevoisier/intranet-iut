import type { PageVisibility } from "./access";
import type { DuplicationMode } from "./duplication";
import { parisLocalToDate } from "./format";

export const TITLE_MIN = 3;
export const TITLE_MAX = 150;
export const CONTENT_MAX = 200_000;

const visibilities: PageVisibility[] = ["ENSEIGNANTS", "INSCRITS", "ORGANISATION", "DEPARTEMENTS", "GROUPES"];
const modes: DuplicationMode[] = ["tout", "structure", "sans-corriges"];

export function isVisibility(v: unknown): v is PageVisibility {
  return typeof v === "string" && (visibilities as string[]).includes(v);
}

export function isDuplicationMode(v: unknown): v is DuplicationMode {
  return typeof v === "string" && (modes as string[]).includes(v);
}

/** Titre de page : 3 à 150 caractères, espaces normalisés. Retourne le titre nettoyé ou un message d'erreur. */
export function validateTitle(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Le titre est obligatoire." };
  const value = raw.replace(/\s+/g, " ").trim();
  if (value.length < TITLE_MIN) return { ok: false, error: `Le titre doit compter au moins ${TITLE_MIN} caractères.` };
  if (value.length > TITLE_MAX) return { ok: false, error: `Le titre ne peut pas dépasser ${TITLE_MAX} caractères.` };
  return { ok: true, value };
}

/** Identifiant de ressource : chaîne courte sans caractère exotique. */
export function isId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
}

/** Comparaison de titres entre frères, insensible à la casse et aux accents. */
export function sameTitle(a: string, b: string): boolean {
  const n = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
  return n(a) === n(b);
}

/** Visibilités dont le public est une liste de départements ou de groupes (CoursePageAudience). */
export function needsAudience(v: PageVisibility): boolean {
  return v === "DEPARTEMENTS" || v === "GROUPES";
}

const TWO_YEARS = 2 * 365 * 24 * 3600 * 1000;

/** Date de publication programmée : « AAAA-MM-JJThh:mm » (heure de Paris) ou absente ; au plus deux ans devant. */
export function parsePublishAt(raw: unknown, now: Date = new Date()): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Date de publication invalide." };
  const d = parisLocalToDate(raw);
  if (!d) return { ok: false, error: "Date de publication invalide." };
  if (d.getTime() - now.getTime() > TWO_YEARS) return { ok: false, error: "La publication ne peut pas être programmée à plus de deux ans." };
  return { ok: true, value: d };
}
