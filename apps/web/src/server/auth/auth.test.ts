import { describe, expect, it } from "vitest";
import { lireReponseCas, urlValidationCas } from "./cas";
import { lireJeton, signerJeton } from "./jeton";
import { profilDepuisUserinfo } from "./oidc";
import { roleDepuisAffiliation, separerNom } from "./profil";

const succes = `<cas:serviceResponse xmlns:cas='http://www.yale.edu/tp/cas'><cas:authenticationSuccess><cas:user>ada01</cas:user><cas:attributes>
<cas:uid>ada01</cas:uid><cas:mail>Ada.Test@demo.invalid</cas:mail><cas:sn>Test</cas:sn><cas:givenName>Ada</cas:givenName>
<cas:eduPersonAffiliation>student</cas:eduPersonAffiliation><cas:eduPersonAffiliation>member</cas:eduPersonAffiliation></cas:attributes></cas:authenticationSuccess></cas:serviceResponse>`;

describe("jeton", () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  it("accepte un jeton valide, refuse une signature altérée, un autre secret et l'expiration", () => {
    const j = signerJeton({ u: "a", o: "b", exp }, "secret-de-test-123456");
    expect(lireJeton<{ u: string; exp: number }>(j, "secret-de-test-123456")?.u).toBe("a");
    // On altère un caractère du milieu de la signature : les derniers caractères base64 portent des bits inutilisés et peuvent ne rien changer.
    const milieu = j.length - 20;
    const altere = j.slice(0, milieu) + (j[milieu] === "A" ? "B" : "A") + j.slice(milieu + 1);
    expect(lireJeton(altere, "secret-de-test-123456")).toBeNull();
    expect(lireJeton(j, "autre-secret-1234567")).toBeNull();
    expect(lireJeton(signerJeton({ u: "a", exp: exp - 120 }, "s".repeat(20)), "s".repeat(20))).toBeNull();
    expect(lireJeton(undefined, "x".repeat(20))).toBeNull();
  });
});

describe("CAS 3", () => {
  it("lit uid, mail, nom, prénom et affiliations multiples", () => {
    const r = lireReponseCas(succes);
    expect(r).toEqual({ ok: true, profil: { provider: "cas", subject: "ada01", email: "ada.test@demo.invalid", prenom: "Ada", nom: "Test", affiliations: ["student", "member"] } });
  });
  it("retombe sur displayName et sur cas:user", () => {
    const r = lireReponseCas(`<cas:serviceResponse><cas:authenticationSuccess><cas:user>bob</cas:user><cas:attributes><cas:mail>b@demo.invalid</cas:mail><cas:displayName>Bob DURAND</cas:displayName></cas:attributes></cas:authenticationSuccess></cas:serviceResponse>`);
    expect(r.ok && r.profil).toMatchObject({ subject: "bob", prenom: "Bob", nom: "DURAND" });
  });
  it("signale un échec et l'absence de courriel", () => {
    expect(lireReponseCas(`<cas:serviceResponse><cas:authenticationFailure code="INVALID_TICKET">Ticket ST-1 inconnu</cas:authenticationFailure></cas:serviceResponse>`)).toEqual({ ok: false, raison: "Ticket ST-1 inconnu" });
    expect(lireReponseCas(`<cas:serviceResponse><cas:authenticationSuccess><cas:user>x</cas:user></cas:authenticationSuccess></cas:serviceResponse>`).ok).toBe(false);
    expect(lireReponseCas("pas du xml").ok).toBe(false);
  });
  it("encode le service et le ticket", () => {
    expect(urlValidationCas("https://cas.demo.invalid/cas/", "https://nexus.demo.invalid/cb?x=1", "ST-1 2")).toBe(
      "https://cas.demo.invalid/cas/p3/serviceValidate?service=https%3A%2F%2Fnexus.demo.invalid%2Fcb%3Fx%3D1&ticket=ST-1%202",
    );
  });
});

describe("OpenID Connect et affiliations", () => {
  it("normalise userinfo", () => {
    expect(profilDepuisUserinfo({ sub: "s1", email: "A@demo.invalid", given_name: "Ada", family_name: "Test", eduperson_affiliation: ["faculty"] })).toMatchObject({ subject: "s1", email: "a@demo.invalid", affiliations: ["faculty"] });
    expect("erreur" in profilDepuisUserinfo({ sub: "s1" })).toBe(true);
  });
  it("n'attribue un rôle qu'aux enseignants et étudiants", () => {
    expect(roleDepuisAffiliation(["employee", "faculty@univ.invalid"])).toBe("ENSEIGNANT");
    expect(roleDepuisAffiliation(["student"])).toBe("ETUDIANT");
    expect(roleDepuisAffiliation(["employee", "member"])).toBeNull();
  });
  it("sépare un nom complet", () => {
    expect(separerNom("Ada Lise TEST")).toEqual({ prenom: "Ada Lise", nom: "TEST" });
    expect(separerNom("Ada Test")).toEqual({ prenom: "Ada", nom: "Test" });
  });
});
