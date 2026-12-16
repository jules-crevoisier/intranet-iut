/** Réglages de connexion (CAS, OpenID Connect) saisis par l'administrateur. Aucun secret : le secret OIDC reste en variable d'environnement. */
export interface ValeurConnexion {
  cas: { url: string } | null;
  oidc: { issuer: string; clientId: string; portees: string } | null;
  creationAuto: boolean;
}

const adresse = (u: string) => /^https:\/\/[^\s/]+(\/\S*)?$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/.test(u);

export function analyserConnexion(brut: Record<string, string>): { valeur?: ValeurConnexion; erreurs: Record<string, string> } {
  const casUrl = (brut.casUrl ?? "").trim().replace(/\/+$/, "");
  const issuer = (brut.oidcIssuer ?? "").trim().replace(/\/+$/, "");
  const clientId = (brut.oidcClientId ?? "").trim();
  const portees = (brut.oidcPortees ?? "").trim() || "openid profile email";
  const erreurs: Record<string, string> = {};
  if (casUrl && !adresse(casUrl)) erreurs.casUrl = "Adresse en https:// attendue, par exemple https://cas.exemple.fr/cas.";
  if (issuer && !adresse(issuer)) erreurs.oidcIssuer = "Adresse en https:// attendue.";
  if (issuer && !clientId) erreurs.oidcClientId = "L’identifiant client est obligatoire avec un fournisseur OpenID Connect.";
  if (!issuer && clientId) erreurs.oidcIssuer = "Indiquez l’adresse du fournisseur.";
  if (!/^[\w.:\-\s]+$/.test(portees) || !/\bopenid\b/.test(portees)) erreurs.oidcPortees = "Portées séparées par des espaces, dont « openid ».";
  if (Object.keys(erreurs).length) return { erreurs };
  return {
    erreurs,
    valeur: { cas: casUrl ? { url: casUrl } : null, oidc: issuer ? { issuer, clientId, portees } : null, creationAuto: brut.creationAuto === "1" },
  };
}
