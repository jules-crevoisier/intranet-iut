import { describe, expect, it } from "vitest";
import { evaluerQuorum } from "./quorum";

const m = (present: boolean, president = false) => ({ present, president });

describe("quorum du jury", () => {
  it("est atteint avec assez de présents dont le président", () => {
    const e = evaluerQuorum([m(true, true), m(true), m(true), m(false)], 3);
    expect(e.atteint).toBe(true);
    expect(e.presents).toBe(3);
    expect(e.manque).toBe("");
  });
  it("exige le nombre minimal de présents", () => {
    const e = evaluerQuorum([m(true, true), m(true), m(false)], 3);
    expect(e.atteint).toBe(false);
    expect(e.manque).toContain("il manque 1 membre présent");
  });
  it("exige la présence du président", () => {
    const e = evaluerQuorum([m(true), m(true), m(true), m(false, true)], 3);
    expect(e.atteint).toBe(false);
    expect(e.manque).toContain("le président n’est pas marqué présent");
  });
  it("signale l'absence de président désigné", () => {
    expect(evaluerQuorum([m(true), m(true), m(true)], 3).manque).toContain("aucun président");
  });
  it("accorde le pluriel", () => {
    expect(evaluerQuorum([], 3).manque).toContain("il manque 3 membres présents");
  });
});
