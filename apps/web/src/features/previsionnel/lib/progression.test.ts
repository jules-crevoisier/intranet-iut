import { describe, expect, it } from "vitest";
import { durationGap, findCycle, moveBy, moveTo, orderViolations } from "./progression";

describe("progression : ordre au clavier", () => {
  const ids = ["a", "b", "c", "d"];
  it("monte et descend d'un rang", () => {
    expect(moveBy(ids, "c", -1)).toEqual(["a", "c", "b", "d"]);
    expect(moveBy(ids, "b", 1)).toEqual(["a", "c", "b", "d"]);
  });
  it("ne sort pas des bornes", () => {
    expect(moveBy(ids, "a", -1)).toEqual(ids);
    expect(moveBy(ids, "d", 1)).toEqual(ids);
  });
  it("déplace à une position donnée", () => {
    expect(moveTo(ids, "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveTo(ids, "a", 99)).toEqual(["b", "c", "d", "a"]);
  });
});

describe("progression : dépendances", () => {
  it("détecte le cycle A -> B -> A et donne le chemin (PRE-CA-04)", () => {
    const cycle = findCycle([
      { itemId: "B", prerequisiteId: "A" },
      { itemId: "A", prerequisiteId: "B" },
    ]);
    expect(cycle).not.toBeNull();
    expect(cycle![0]).toBe(cycle![cycle!.length - 1]);
    expect(new Set(cycle)).toEqual(new Set(["A", "B"]));
  });
  it("ne signale rien pour une chaîne", () => {
    expect(findCycle([{ itemId: "C", prerequisiteId: "B" }, { itemId: "B", prerequisiteId: "A" }])).toBeNull();
  });
  it("repère un prérequis placé après la séance", () => {
    const items = [
      { id: "A", position: 1, kind: "CM", durationMinutes: 90, title: "A", isEvaluation: false },
      { id: "B", position: 2, kind: "TD", durationMinutes: 90, title: "B", isEvaluation: false },
    ];
    expect(orderViolations(items, [{ itemId: "A", prerequisiteId: "B" }])).toHaveLength(1);
    expect(orderViolations(items, [{ itemId: "B", prerequisiteId: "A" }])).toHaveLength(0);
  });
  it("calcule l'écart de durée avec le volume", () => {
    expect(durationGap([{ durationMinutes: 540 }], 32)).toBe(540 - 1920);
  });
});
