import { describe, expect, it } from "vitest";
import { etatRendu, lireGrille, lireModulation, noteEquipe, noteIndividuelle } from "./sae";

const criteres = [
  { id: "a", label: "Code", max: 6 },
  { id: "b", label: "Design", max: 4 },
];

describe("lireGrille", () => {
  it("lit les critères et signale les lignes invalides", () => {
    const r = lireGrille("Qualité du code = 6\nDesign: 4 pts\n\nn'importe quoi\nCode = 2\nDesign = 1");
    expect(r.criteres).toEqual([{ label: "Qualité du code", max: 6 }, { label: "Design", max: 4 }, { label: "Code", max: 2 }]);
    expect(r.erreurs).toEqual(["Ligne 4 : écrivez « Libellé = points », par exemple « Qualité du code = 6 ».", "Ligne 6 : le critère « Design » existe déjà."]);
  });
  it("accepte la virgule décimale", () => {
    expect(lireGrille("Oral = 2,5").criteres[0]?.max).toBe(2.5);
  });
});

describe("notes", () => {
  it("ramène la somme des points au barème", () => {
    expect(noteEquipe(criteres, { a: 5, b: 3 }, 20)).toBe(16);
    expect(noteEquipe(criteres, { a: 6, b: 4 }, 10)).toBe(10);
  });
  it("attend tous les critères et borne chaque critère à son maximum", () => {
    expect(noteEquipe(criteres, { a: 5 }, 20)).toBeNull();
    expect(noteEquipe(criteres, { a: 99, b: -3 }, 20)).toBe(12);
    expect(noteEquipe([], {}, 20)).toBeNull();
  });
  it("applique la modulation entre 0 et le barème", () => {
    expect(noteIndividuelle(16, 1.5, 20)).toBe(17.5);
    expect(noteIndividuelle(19.5, 3, 20)).toBe(20);
    expect(noteIndividuelle(1, -4, 20)).toBe(0);
  });
  it("limite la modulation à ±5", () => {
    expect(lireModulation("")).toBe(0);
    expect(lireModulation("-2,5")).toBe(-2.5);
    expect(lireModulation("6")).toBeNull();
    expect(lireModulation("abc")).toBeNull();
  });
});

describe("rendu", () => {
  const jour = new Date("2027-01-15T00:00:00.000Z");
  it("détecte le retard", () => {
    expect(etatRendu(jour, null, new Date("2027-01-15T12:00:00Z"))).toBe("A_RENDRE");
    expect(etatRendu(jour, null, new Date("2027-01-16T12:00:00Z"))).toBe("EN_RETARD");
    expect(etatRendu(jour, new Date("2027-01-15T22:00:00Z"))).toBe("RENDU");
    expect(etatRendu(jour, new Date("2027-01-16T09:00:00Z"))).toBe("RENDU_EN_RETARD");
    expect(etatRendu(null, null)).toBe("A_RENDRE");
  });
});
