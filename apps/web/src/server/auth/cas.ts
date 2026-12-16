import { separerNom, type ProfilSso } from "./profil";

/** CAS protocole 3 : URLs et lecture de la réponse `serviceValidate`. */
const sansSlash = (u: string) => u.replace(/\/+$/, "");

export const urlConnexionCas = (cas: string, service: string) => `${sansSlash(cas)}/login?service=${encodeURIComponent(service)}`;
export const urlDeconnexionCas = (cas: string, retour: string) => `${sansSlash(cas)}/logout?service=${encodeURIComponent(retour)}`;
export const urlValidationCas = (cas: string, service: string, ticket: string) =>
  `${sansSlash(cas)}/p3/serviceValidate?service=${encodeURIComponent(service)}&ticket=${encodeURIComponent(ticket)}`;

const decoder = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&").trim();

/** Toutes les valeurs d'un élément (préfixe d'espace de noms ignoré) ; les attributs CAS peuvent être répétés. */
function valeurs(xml: string, noms: string[]): string[] {
  const out: string[] = [];
  for (const nom of noms) {
    const re = new RegExp(`<(?:[\\w-]+:)?${nom}>([^<]*)</(?:[\\w-]+:)?${nom}>`, "gi");
    for (const m of xml.matchAll(re)) {
      const v = decoder(m[1] ?? "");
      if (v) out.push(v);
    }
  }
  return out;
}

export type ReponseCas = { ok: true; profil: ProfilSso } | { ok: false; raison: string };

/**
 * Attributs lus : uid (sinon l'identifiant `cas:user`), mail, sn/nom, givenName/prénom (sinon displayName/cn),
 * eduPersonAffiliation (une ou plusieurs valeurs).
 */
export function lireReponseCas(xml: string): ReponseCas {
  if (/<(?:[\w-]+:)?authenticationFailure/i.test(xml)) {
    const m = xml.match(/<(?:[\w-]+:)?authenticationFailure[^>]*>([^<]*)</i);
    return { ok: false, raison: decoder(m?.[1] ?? "") || "Ticket refusé par le serveur CAS." };
  }
  if (!/<(?:[\w-]+:)?authenticationSuccess/i.test(xml)) return { ok: false, raison: "Réponse CAS illisible." };
  const uid = valeurs(xml, ["uid"])[0] ?? valeurs(xml, ["user"])[0];
  if (!uid) return { ok: false, raison: "Identifiant absent de la réponse CAS." };
  const mail = (valeurs(xml, ["mail", "email"])[0] ?? "").toLowerCase();
  let nom = valeurs(xml, ["sn", "nom", "lastName", "family_name"])[0] ?? "";
  let prenom = valeurs(xml, ["givenName", "prenom", "firstName", "given_name"])[0] ?? "";
  if (!nom || !prenom) {
    const complet = valeurs(xml, ["displayName", "cn"])[0];
    if (complet) {
      const s = separerNom(complet);
      nom ||= s.nom;
      prenom ||= s.prenom;
    }
  }
  const affiliations = valeurs(xml, ["eduPersonAffiliation", "eduPersonPrimaryAffiliation", "affiliation"]);
  if (!mail) return { ok: false, raison: "Adresse électronique absente de la réponse CAS (attribut mail)." };
  return { ok: true, profil: { provider: "cas", subject: uid, email: mail, prenom: prenom || uid, nom: nom || uid, affiliations } };
}
