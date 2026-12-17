import { describe, expect, it } from "vitest";
import { lireAnnuaire, lireRole } from "./import-annuaire";

describe("lireRole", () => {
  it("accepte le code ou le libellé, sans tenir compte des accents", () => {
    expect(lireRole("ENSEIGNANT")).toBe("ENSEIGNANT");
    expect(lireRole("Chef de département")).toBe("CHEF_DEPARTEMENT");
    expect(lireRole("secretariat")).toBe("SECRETARIAT");
    expect(lireRole("Responsable de l’emploi du temps")).toBe("RESPONSABLE_EDT");
    expect(lireRole("pirate")).toBeNull();
  });
});

describe("lireAnnuaire", () => {
  it("lit un fichier avec en-tête, séparateur point-virgule et rôle par défaut", () => {
    const r = lireAnnuaire("Prénom;Nom;Courriel;Rôle\nAda;Test;ada@demo.invalid;Enseignant\nBob;Essai;BOB@demo.invalid;", "ETUDIANT");
    expect(r.erreurs).toEqual([]);
    expect(r.lignes).toEqual([
      { ligne: 2, prenom: "Ada", nom: "Test", email: "ada@demo.invalid", role: "ENSEIGNANT" },
      { ligne: 3, prenom: "Bob", nom: "Essai", email: "bob@demo.invalid", role: "ETUDIANT" },
    ]);
  });

  it("détecte la virgule et les champs entre guillemets", () => {
    const r = lireAnnuaire('Ada,"Du, Pont",ada@demo.invalid', "ETUDIANT");
    expect(r.lignes[0]?.nom).toBe("Du, Pont");
  });

  it("signale les lignes invalides avec leur numéro et les doublons", () => {
    const r = lireAnnuaire("Ada;Test;pas-un-mail\nBob;Essai;bob@demo.invalid\nBob;Autre;bob@demo.invalid\nZoe;Nom;zoe@demo.invalid;inconnu", "ETUDIANT");
    expect(r.lignes).toHaveLength(1);
    expect(r.erreurs).toEqual([
      "Ligne 1 : courriel invalide.",
      "Ligne 3 : courriel déjà présent à la ligne 2.",
      "Ligne 4 : rôle inconnu « inconnu ».",
    ]);
  });

  it("exige un rôle quand il n'y a pas de rôle par défaut", () => {
    const r = lireAnnuaire("Ada;Test;ada@demo.invalid", null);
    expect(r.erreurs[0]).toContain("rôle absent");
  });
});
