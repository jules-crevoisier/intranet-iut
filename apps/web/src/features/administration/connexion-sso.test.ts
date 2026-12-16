import { describe, expect, it } from "vitest";
import { analyserConnexion } from "./connexion-sso";

describe("analyserConnexion", () => {
  it("accepte un CAS seul et retire la barre finale", () => {
    expect(analyserConnexion({ casUrl: "https://cas.demo.invalid/cas/", creationAuto: "1" }).valeur).toEqual({ cas: { url: "https://cas.demo.invalid/cas" }, oidc: null, creationAuto: true });
  });
  it("exige https, l'identifiant client et la portée openid", () => {
    expect(analyserConnexion({ casUrl: "http://cas.demo.invalid" }).erreurs.casUrl).toBeTruthy();
    expect(analyserConnexion({ oidcIssuer: "https://idp.demo.invalid" }).erreurs.oidcClientId).toBeTruthy();
    expect(analyserConnexion({ oidcIssuer: "https://idp.demo.invalid", oidcClientId: "x", oidcPortees: "profile" }).erreurs.oidcPortees).toBeTruthy();
  });
  it("accepte tout vide : aucune méthode configurée", () => {
    expect(analyserConnexion({}).valeur).toEqual({ cas: null, oidc: null, creationAuto: false });
  });
});
