/** Validation des formulaires de gestion des annonces et des liens rapides (pure, testable). */
import { analyserMotsCles, estCategorie } from "./categories";
import { urlValide } from "./format";

export const ROLES_DB = [
  { id: "ETUDIANT", label: "Étudiants" },
  { id: "ENSEIGNANT", label: "Enseignants" },
  { id: "VACATAIRE", label: "Vacataires" },
  { id: "RESPONSABLE_EDT", label: "Responsables de l’emploi du temps" },
  { id: "RESPONSABLE_FORMATION", label: "Responsables de formation" },
  { id: "CHEF_DEPARTEMENT", label: "Chefs de département" },
  { id: "GESTIONNAIRE", label: "Gestionnaires" },
  { id: "SECRETARIAT", label: "Secrétariat" },
  { id: "DIRECTION", label: "Direction" },
  { id: "ADMIN", label: "Administrateurs" },
] as const;
export type RoleDb = (typeof ROLES_DB)[number]["id"];

const idsRoles: readonly string[] = ROLES_DB.map((r) => r.id);

export interface AnnonceSaisie {
  title: string;
  body: string;
  authorLabel: string;
  audience: RoleDb[];
  groupIds: string[];
  category: string;
  tags: string[];
  pinned: boolean;
  /** AAAA-MM-JJ ou vide. */
  publieLe: string;
  expireLe: string;
  scopeId: string | null;
}

const ymd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export function analyserAnnonce(f: FormData): { ok: true; valeur: AnnonceSaisie } | { ok: false; erreurs: string[] } {
  const t = (n: string) => String(f.get(n) ?? "").trim();
  const title = t("title");
  const body = String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  const authorLabel = t("authorLabel");
  const publieLe = t("publieLe");
  const expireLe = t("expireLe");
  const scope = t("scopeId");
  const audience = f.getAll("audience").map(String);
  const groupIds = [...new Set(f.getAll("groupIds").map((g) => String(g).trim()).filter(Boolean))];
  const category = t("category") || "GENERAL";
  const motsCles = analyserMotsCles(t("tags"));
  const erreurs: string[] = [];
  if (!estCategorie(category)) erreurs.push("La catégorie choisie n’existe pas.");
  if (motsCles.erreur) erreurs.push(motsCles.erreur);
  if (title.length < 3 || title.length > 140) erreurs.push("Le titre comporte entre 3 et 140 caractères.");
  if (body.length < 10 || body.length > 8000) erreurs.push("Le texte comporte entre 10 et 8 000 caractères.");
  if (authorLabel.length < 2 || authorLabel.length > 80) erreurs.push("Le service émetteur comporte entre 2 et 80 caractères.");
  if (audience.some((a) => !idsRoles.includes(a))) erreurs.push("Un des publics choisis n’existe pas.");
  if (groupIds.length > 40 || groupIds.some((g) => g.length > 40)) erreurs.push("Trop de groupes ciblés ou identifiant invalide.");
  if (publieLe && !ymd(publieLe)) erreurs.push("La date de publication n’est pas valide.");
  if (expireLe && !ymd(expireLe)) erreurs.push("La date de fin d’affichage n’est pas valide.");
  if (ymd(publieLe) && ymd(expireLe) && expireLe < publieLe) erreurs.push("La fin d’affichage ne peut pas précéder la publication.");
  if (erreurs.length) return { ok: false, erreurs };
  return {
    ok: true,
    valeur: {
      title,
      body,
      authorLabel,
      audience: audience as RoleDb[],
      groupIds,
      category,
      tags: motsCles.tags,
      pinned: f.get("pinned") === "on" || f.get("pinned") === "true",
      publieLe,
      expireLe,
      scopeId: scope && scope !== "tous" ? scope : null,
    },
  };
}

export interface LienSaisi {
  label: string;
  url: string;
  description: string | null;
  audience: RoleDb[];
}

export function analyserLien(f: FormData): { ok: true; valeur: LienSaisi } | { ok: false; erreurs: string[] } {
  const t = (n: string) => String(f.get(n) ?? "").trim();
  const label = t("label");
  const url = t("url");
  const description = t("description");
  const audience = f.getAll("audience").map(String);
  const erreurs: string[] = [];
  if (label.length < 2 || label.length > 60) erreurs.push("L’intitulé comporte entre 2 et 60 caractères.");
  if (!urlValide(url)) erreurs.push("L’adresse doit commencer par https://, http://, mailto: ou « / » pour une page interne.");
  if (description.length > 120) erreurs.push("La description comporte 120 caractères au plus.");
  if (audience.some((a) => !idsRoles.includes(a))) erreurs.push("Un des publics choisis n’existe pas.");
  if (erreurs.length) return { ok: false, erreurs };
  return { ok: true, valeur: { label, url, description: description || null, audience: audience as RoleDb[] } };
}

/** Échange la position d'un élément avec son voisin ; renvoie les ids dans le nouvel ordre. */
export function deplacer(ids: readonly string[], id: string, sens: "haut" | "bas"): string[] {
  const i = ids.indexOf(id);
  const j = sens === "haut" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return [...ids];
  const r = [...ids];
  [r[i], r[j]] = [r[j]!, r[i]!];
  return r;
}
