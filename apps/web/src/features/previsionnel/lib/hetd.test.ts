import { describe, expect, it } from "vitest";
import { computeService, DEFAULT_HETD_COEFFICIENTS, toHetd, validateCoefficients } from "./hetd";

describe("calcul des heures équivalent TD", () => {
  it("compte un CM de 12 h à 18 HETD avec le coefficient 1,5 (PRE-CA-03)", () => {
    expect(toHetd({ CM: 12 })).toBe(18);
  });

  it("applique les coefficients par type et accepte des coefficients personnalisés", () => {
    expect(toHetd({ CM: 4, TD: 10, TP: 8, PTUT: 2 })).toBe(26);
    expect(toHetd({ CM: 4, TP: 8 }, { ...DEFAULT_HETD_COEFFICIENTS, TP: 0.67, CM: 1.25 })).toBe(10.36);
  });

  it("annonce « 8 HETD au-dessus du service » pour 200 HETD réparties contre 192 dus (PRE-CA-02)", () => {
    const s = computeService({ lines: [{ courseId: "a", code: "R1.01", title: "Intégration web", hours: { TD: 200 } }], due: 192 });
    expect(s.balance).toBe(8);
    expect(s.state).toBe("sur-service");
    expect(s.label).toBe("8 HETD au-dessus du service");
  });

  it("signale un sous-service et un service exactement atteint", () => {
    const sous = computeService({ lines: [{ courseId: "a", code: "A", title: "A", hours: { TD: 100 } }], due: 192 });
    expect(sous.state).toBe("sous-service");
    expect(sous.label).toBe("92 HETD en dessous du service");
    const egal = computeService({ lines: [{ courseId: "a", code: "A", title: "A", hours: { TD: 192 } }], due: 192 });
    expect(egal.state).toBe("equilibre");
  });

  it("ne descend jamais sous 0 de service dû après décharges", () => {
    const s = computeService({ lines: [], due: 96, reductions: 150 });
    expect(s.effectiveDue).toBe(0);
    expect(s.balance).toBe(0);
  });

  it("n'alerte pas dans la tolérance de dépassement", () => {
    const s = computeService({ lines: [{ courseId: "a", code: "A", title: "A", hours: { TD: 194 } }], due: 192, tolerance: 4 });
    expect(s.state).toBe("dans-la-tolerance");
    expect(s.label).toContain("dans la tolérance");
  });

  it("n'invente pas de solde sans service dû (vacataire)", () => {
    const s = computeService({ lines: [{ courseId: "a", code: "A", title: "A", hours: { CM: 2, TD: 4 } }], due: null });
    expect(s.balance).toBeNull();
    expect(s.totalHetd).toBe(7);
    expect(s.hoursByType).toEqual({ CM: 2, TD: 4, TP: 0, PTUT: 0 });
  });

  it("refuse des coefficients nuls ou négatifs", () => {
    const r = validateCoefficients({ CM: 1.5, TD: 0, TP: -1, PTUT: 1 });
    expect(r.ok).toBe(false);
    expect(validateCoefficients({ CM: 1.5, TD: 1, TP: 1, PTUT: 1 }).ok).toBe(true);
  });
});
