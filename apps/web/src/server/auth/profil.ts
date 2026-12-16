/** Profil normalisé reçu d'un fournisseur d'identité (CAS, OpenID Connect). */
export interface ProfilSso {
  provider: "cas" | "oidc";
  /** Identifiant stable chez le fournisseur (uid CAS, sub OIDC). */
  subject: string;
  email: string;
  prenom: string;
  nom: string;
  /** Valeurs d'affiliation brutes (student, faculty, employee…). */
  affiliations: string[];
}

export type RoleCree = "ETUDIANT" | "ENSEIGNANT";

/**
 * Rôle attribué à un compte créé automatiquement, d'après l'affiliation eduPerson.
 * Les personnels administratifs ne sont jamais créés seuls : leurs droits sont donnés par l'administrateur.
 */
export function roleDepuisAffiliation(affiliations: string[]): RoleCree | null {
  const a = affiliations.map((x) => x.toLowerCase().split("@")[0]!.trim());
  if (a.some((x) => x === "faculty" || x === "teacher" || x === "researcher")) return "ENSEIGNANT";
  if (a.some((x) => x === "student" || x === "alum")) return "ETUDIANT";
  return null;
}

/** Sépare « Prénom NOM » quand le fournisseur ne donne qu'un nom complet. */
export function separerNom(complet: string): { prenom: string; nom: string } {
  const mots = complet.trim().split(/\s+/).filter(Boolean);
  if (mots.length <= 1) return { prenom: "", nom: mots[0] ?? "" };
  const majuscules = mots.filter((m) => m === m.toUpperCase() && /[A-ZÀ-Ý]/.test(m));
  if (majuscules.length > 0 && majuscules.length < mots.length) {
    return { prenom: mots.filter((m) => !majuscules.includes(m)).join(" "), nom: majuscules.join(" ") };
  }
  return { prenom: mots.slice(0, -1).join(" "), nom: mots[mots.length - 1]! };
}
