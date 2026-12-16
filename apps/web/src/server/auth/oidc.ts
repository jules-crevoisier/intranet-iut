import { createHash, randomBytes } from "node:crypto";
import { separerNom, type ProfilSso } from "./profil";

/** OpenID Connect, flux code + PKCE. Les profils viennent du point d'accès userinfo, appelé directement en TLS. */
export interface DecouverteOidc {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
}

export const aleatoire = (n = 32) => randomBytes(n).toString("base64url");
export const defiPkce = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

export function urlAutorisation(d: DecouverteOidc, o: { clientId: string; redirection: string; etat: string; defi: string; portees: string }) {
  const p = new URLSearchParams({ response_type: "code", client_id: o.clientId, redirect_uri: o.redirection, scope: o.portees, state: o.etat, code_challenge: o.defi, code_challenge_method: "S256" });
  return `${d.authorization_endpoint}?${p}`;
}

const liste = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);

export function profilDepuisUserinfo(u: Record<string, unknown>): ProfilSso | { erreur: string } {
  const sub = typeof u.sub === "string" ? u.sub : "";
  const email = typeof u.email === "string" ? u.email.toLowerCase() : "";
  if (!sub) return { erreur: "Identifiant (sub) absent de la réponse du fournisseur." };
  if (!email) return { erreur: "Adresse électronique absente de la réponse du fournisseur." };
  let prenom = typeof u.given_name === "string" ? u.given_name : "";
  let nom = typeof u.family_name === "string" ? u.family_name : "";
  if ((!prenom || !nom) && typeof u.name === "string") {
    const s = separerNom(u.name);
    prenom ||= s.prenom;
    nom ||= s.nom;
  }
  const affiliations = [...liste(u.eduperson_affiliation), ...liste(u.eduPersonAffiliation), ...liste(u.affiliation)];
  return { provider: "oidc", subject: sub, email, prenom: prenom || email, nom: nom || email, affiliations };
}
