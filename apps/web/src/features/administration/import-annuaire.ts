/** Lecture d'un fichier d'annuaire (CSV collé ou envoyé) : une personne par ligne, séparateur « ; », « , » ou tabulation. */

export const ROLES_IMPORT = ["ETUDIANT", "ENSEIGNANT", "VACATAIRE", "RESPONSABLE_EDT", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "GESTIONNAIRE", "SECRETARIAT", "DIRECTION", "ADMIN"] as const;
export type RoleImport = (typeof ROLES_IMPORT)[number];

export interface LigneImport {
  ligne: number;
  prenom: string;
  nom: string;
  email: string;
  role: RoleImport;
}

export interface ResultatLecture {
  lignes: LigneImport[];
  erreurs: string[];
}

export const MAX_LIGNES_IMPORT = 500;

const courriel = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, " ").replace(/\s+/g, " ").trim();

const libelles: Record<string, RoleImport> = {
  etudiant: "ETUDIANT",
  enseignant: "ENSEIGNANT",
  vacataire: "VACATAIRE",
  "responsable de l emploi du temps": "RESPONSABLE_EDT",
  "responsable edt": "RESPONSABLE_EDT",
  "responsable de formation": "RESPONSABLE_FORMATION",
  "chef de departement": "CHEF_DEPARTEMENT",
  gestionnaire: "GESTIONNAIRE",
  secretariat: "SECRETARIAT",
  direction: "DIRECTION",
  administrateur: "ADMIN",
};

/** Rôle à partir d'un code (ENSEIGNANT) ou d'un libellé (Enseignant, Chef de département). */
export function lireRole(brut: string): RoleImport | null {
  const code = brut.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if ((ROLES_IMPORT as readonly string[]).includes(code)) return code as RoleImport;
  return libelles[sansAccent(brut)] ?? null;
}

function separateur(ligne: string): string {
  const compte = (c: string) => ligne.split(c).length - 1;
  const candidats = [";", "\t", ","].map((c) => [c, compte(c)] as const).sort((a, b) => b[1] - a[1]);
  return candidats[0]![1] > 0 ? candidats[0]![0] : ";";
}

/** Découpe une ligne en respectant les champs entre guillemets. */
function decouper(ligne: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let guillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]!;
    if (c === '"') {
      if (guillemets && ligne[i + 1] === '"') {
        cur += '"';
        i++;
      } else guillemets = !guillemets;
    } else if (c === sep && !guillemets) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Colonnes attendues : prénom, nom, courriel, rôle (facultatif, sinon `roleParDefaut`).
 * Une première ligne d'en-tête est reconnue et ignorée. Les erreurs citent le numéro de ligne du fichier.
 */
export function lireAnnuaire(texte: string, roleParDefaut: RoleImport | null): ResultatLecture {
  const brutes = texte.replace(/^﻿/, "").split(/\r?\n/);
  const lignes: LigneImport[] = [];
  const erreurs: string[] = [];
  const vus = new Map<string, number>();
  let sep: string | null = null;
  let lues = 0;
  brutes.forEach((brute, i) => {
    if (!brute.trim()) return;
    const numero = i + 1;
    sep ??= separateur(brute);
    const c = decouper(brute, sep);
    if (lues === 0 && /^(courriel|e-?mail|mail|adresse.*)$/i.test(c[2] ?? "")) {
      lues++;
      return;
    }
    lues++;
    if (lues > MAX_LIGNES_IMPORT + 1) return;
    const [prenom = "", nom = "", email = "", roleBrut = ""] = c;
    const adresse = email.toLowerCase();
    const role = roleBrut ? lireRole(roleBrut) : roleParDefaut;
    const problemes: string[] = [];
    if (!prenom || prenom.length > 60) problemes.push("prénom absent ou trop long");
    if (!nom || nom.length > 60) problemes.push("nom absent ou trop long");
    if (!courriel.test(adresse)) problemes.push("courriel invalide");
    if (!role) problemes.push(roleBrut ? `rôle inconnu « ${roleBrut} »` : "rôle absent (choisissez un rôle par défaut)");
    if (!problemes.length && vus.has(adresse)) problemes.push(`courriel déjà présent à la ligne ${vus.get(adresse)}`);
    if (problemes.length || !role) {
      erreurs.push(`Ligne ${numero} : ${problemes.join(", ")}.`);
      return;
    }
    vus.set(adresse, numero);
    lignes.push({ ligne: numero, prenom, nom, email: adresse, role });
  });
  if (lues > MAX_LIGNES_IMPORT + 1) erreurs.push(`Le fichier dépasse ${MAX_LIGNES_IMPORT} personnes : découpez-le en plusieurs imports.`);
  return { lignes, erreurs };
}
