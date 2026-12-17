import { describe, expect, it } from "vitest";
import { reportToCsv } from "./report-csv";

describe("reportToCsv", () => {
  it("écrit les en-têtes et protège les séparateurs", () => {
    const csv = reportToCsv({
      regles: [{ regle: "salle", libelle: "Une salle; une séance", nature: "dure", verifiee: 49, violations: 0 }],
      violations: [{ regle: "salle", message: "Conflit « B101 »", seances: [] }],
      derogations: [],
    });
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines[0]).toBe("Règle;Nature;Éléments contrôlés;Violations");
    expect(lines[1]).toBe('"Une salle; une séance";Règle dure;49;0');
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lines).toContain("Violation;salle;Conflit « B101 »");
  });
});
