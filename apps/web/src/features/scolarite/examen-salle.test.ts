import { describe, expect, it } from "vitest";
import { dureePourEtudiant, placeAdaptee, placesUtiles, repartirSurSalles, seChevauchent, surveillantsRequis, type EtudiantAPlacer } from "./examen-salle";

const jour = new Date("2026-12-18T08:00:00Z");
const tt = [{ kind: "TIERS_TEMPS" as const, extraTimeRatio: null, validFrom: null, validUntil: null }];
const e = (id: string, nom: string, a: EtudiantAPlacer["amenagements"] = []): EtudiantAPlacer => ({ id, nom, amenagements: a });

describe("placement en salle d'examen", () => {
  it("numérote par ordre alphabétique en plaçant d'abord les places adaptées", () => {
    const r = repartirSurSalles([e("1", "Zola"), e("2", "Adam"), e("3", "Moreau", tt)], [{ planId: "p", capacite: 10, alterne: false, accessible: true }], jour);
    expect(r.tables.map((t) => [t.etudiantId, t.numero, t.adapte])).toEqual([["3", 1, true], ["2", 2, false], ["1", 3, false]]);
    expect(r.sansPlace).toEqual([]);
  });
  it("alterne une table sur deux et réduit les places utiles", () => {
    expect(placesUtiles({ capacite: 7, alterne: true })).toBe(4);
    const r = repartirSurSalles([e("1", "A"), e("2", "B"), e("3", "C")], [{ planId: "p", capacite: 6, alterne: true, accessible: false }], jour);
    expect(r.tables.map((t) => t.numero)).toEqual([1, 3, 5]);
  });
  it("déborde sur la salle suivante et signale ceux qui restent sans place", () => {
    const salles = [
      { planId: "a", capacite: 2, alterne: false, accessible: false },
      { planId: "b", capacite: 1, alterne: false, accessible: false },
    ];
    const r = repartirSurSalles([e("1", "A"), e("2", "B"), e("3", "C"), e("4", "D")], salles, jour);
    expect(r.tables.filter((t) => t.planId === "a")).toHaveLength(2);
    expect(r.tables.find((t) => t.planId === "b")?.numero).toBe(1);
    expect(r.sansPlace).toEqual(["D"]);
  });
  it("place les étudiants à place adaptée dans la salle accessible", () => {
    const salles = [
      { planId: "std", capacite: 5, alterne: false, accessible: false },
      { planId: "pmr", capacite: 5, alterne: false, accessible: true },
    ];
    const r = repartirSurSalles([e("1", "A"), e("2", "B", tt)], salles, jour);
    expect(r.tables.find((t) => t.etudiantId === "2")?.planId).toBe("pmr");
  });
  it("ignore un aménagement hors de sa période de validité", () => {
    const expire = [{ ...tt[0]!, validUntil: new Date("2026-01-01") }];
    expect(placeAdaptee(expire, jour)).toBe(false);
    expect(placeAdaptee(tt, jour)).toBe(true);
  });
});

describe("surveillances et durées", () => {
  it("exige deux surveillants, plus un par tranche de trente", () => {
    expect([0, 20, 60, 61, 90].map(surveillantsRequis)).toEqual([2, 2, 2, 3, 3]);
  });
  it("majore d'un tiers la durée du tiers-temps", () => {
    expect(dureePourEtudiant(90, tt, jour)).toBe(120);
    expect(dureePourEtudiant(90, [], jour)).toBe(90);
  });
  it("détecte un chevauchement sans compter la fin exclue", () => {
    const h = (a: number, b: number) => ({ debut: new Date(2026, 11, 18, a), fin: new Date(2026, 11, 18, b) });
    expect(seChevauchent(h(8, 10), h(9, 11))).toBe(true);
    expect(seChevauchent(h(8, 10), h(10, 12))).toBe(false);
  });
});
