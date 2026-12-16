import { describe, expect, it } from "vitest";
import { analyserMotsCles, categorieDe, estCategorie } from "./categories";

describe("mots-clés d'annonce", () => {
  it("normalise, dédoublonne et retire le dièse", () => {
    expect(analyserMotsCles("BDE, #soirée, bde ; Stage ").tags).toEqual(["bde", "soirée", "stage"]);
  });
  it("transforme les espaces en tirets", () => {
    expect(analyserMotsCles("portes ouvertes").tags).toEqual(["portes-ouvertes"]);
  });
  it("refuse plus de six mots-clés ou un mot trop long", () => {
    expect(analyserMotsCles("a,b,c,d,e,f,g").erreur).toBeTruthy();
    expect(analyserMotsCles("x".repeat(25)).erreur).toBeTruthy();
    expect(analyserMotsCles("a$b").erreur).toBeTruthy();
  });
  it("accepte une saisie vide", () => {
    expect(analyserMotsCles("")).toEqual({ tags: [], erreur: null });
  });
  it("retombe sur la catégorie générale", () => {
    expect(categorieDe("INCONNUE").id).toBe("GENERAL");
    expect(estCategorie("URGENT")).toBe(true);
    expect(estCategorie("x")).toBe(false);
  });
});
