import { describe, expect, it } from "vitest";
import { compareDrafts, type CompareRow } from "./compare";

const row = (key: string, over: Partial<CompareRow> = {}): CompareRow => ({
  key,
  label: `Séance ${key}`,
  startsAt: "2026-09-08T06:00:00.000Z",
  endsAt: "2026-09-08T07:30:00.000Z",
  room: "B101",
  teachers: "Enseignant fictif 1",
  ...over,
});

describe("compareDrafts", () => {
  it("compte les séances identiques", () => {
    const r = compareDrafts([row("a"), row("b")], [row("a"), row("b")]);
    expect(r).toMatchObject({ identical: 2, onlyA: [], onlyB: [], changed: [] });
  });

  it("liste les séances propres à chaque brouillon", () => {
    const r = compareDrafts([row("a"), row("b")], [row("b"), row("c")]);
    expect(r.onlyA.map((x) => x.key)).toEqual(["a"]);
    expect(r.onlyB.map((x) => x.key)).toEqual(["c"]);
    expect(r.identical).toBe(1);
  });

  it("décrit les écarts d'horaire, de salle et d'enseignant", () => {
    const r = compareDrafts(
      [row("a")],
      [row("a", { startsAt: "2026-09-09T06:00:00.000Z", endsAt: "2026-09-09T07:30:00.000Z", room: "B104", teachers: "Enseignant fictif 2" })],
    );
    expect(r.changed).toHaveLength(1);
    const d = r.changed[0]!.differences;
    expect(d).toHaveLength(3);
    expect(d[0]).toContain("horaire");
    expect(d[1]).toBe("salle : B101 devient B104");
    expect(d[2]).toContain("enseignants");
  });
});
