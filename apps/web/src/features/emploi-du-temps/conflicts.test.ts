import { describe, expect, it } from "vitest";
import { attendance, detectConflicts, groupsRelated, type ConflictContext, type Slot } from "./conflicts";
import { parisToInstant } from "./dates";

const at = (ymd: string, h: number, m = 0) => parisToInstant(ymd, h * 60 + m).getTime();

const ctx: ConflictContext = {
  groups: {
    promo: { id: "promo", name: "MMI1", parentId: null, headcount: 34 },
    tdA: { id: "tdA", name: "TD A", parentId: "promo", headcount: 17 },
    tdB: { id: "tdB", name: "TD B", parentId: "promo", headcount: 17 },
    tpA1: { id: "tpA1", name: "TP A1", parentId: "tdA", headcount: 8 },
  },
  rooms: {
    r30: { id: "r30", name: "B101", capacity: 30 },
    r40: { id: "r40", name: "Amphi", capacity: 40 },
  },
  teachers: { t1: "Enseignant fictif 1", t2: "Enseignant fictif 2" },
};

const base = (over: Partial<Slot>): Slot => ({
  id: "x",
  label: "Réseaux, TD",
  start: at("2026-09-08", 10),
  end: at("2026-09-08", 12),
  roomId: "r40",
  teacherIds: ["t1"],
  groupIds: ["tdA"],
  ...over,
});

describe("hiérarchie de groupes", () => {
  it("un groupe, son parent et son enfant sont liés", () => {
    expect(groupsRelated("tdA", "tdA", ctx.groups)).toBe(true);
    expect(groupsRelated("promo", "tdA", ctx.groups)).toBe(true);
    expect(groupsRelated("tpA1", "promo", ctx.groups)).toBe(true);
  });
  it("deux groupes frères ne sont pas liés", () => {
    expect(groupsRelated("tdA", "tdB", ctx.groups)).toBe(false);
  });
  it("l'effectif ne compte pas deux fois un groupe et son parent", () => {
    expect(attendance(["promo", "tdA"], ctx.groups)).toBe(34);
    expect(attendance(["tdA", "tdB"], ctx.groups)).toBe(34);
  });
});

describe("detectConflicts", () => {
  it("ne signale rien pour une séance libre", () => {
    expect(detectConflicts(base({}), [], ctx)).toEqual([]);
  });

  it("détecte un enseignant déjà occupé", () => {
    const other = base({ id: "o", label: "Web, TP", roomId: "r30", groupIds: ["tdB"] });
    const res = detectConflicts(base({}), [other], ctx);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ rule: "enseignant", derogable: false, withId: "o" });
    expect(res[0]!.message).toContain("Web, TP");
  });

  it("détecte un conflit de groupe parent contre enfant", () => {
    const other = base({ id: "o", label: "CM", teacherIds: ["t2"], roomId: "r30", groupIds: ["promo"] });
    const res = detectConflicts(base({}), [other], ctx);
    expect(res.map((c) => c.rule)).toEqual(["groupe"]);
    expect(res[0]!.message).toContain("parent et enfant");
  });

  it("autorise deux groupes frères en même temps avec ressources distinctes", () => {
    const other = base({ id: "o", teacherIds: ["t2"], roomId: "r30", groupIds: ["tdB"] });
    expect(detectConflicts(base({}), [other], ctx)).toEqual([]);
  });

  it("détecte une salle déjà prise", () => {
    const other = base({ id: "o", teacherIds: ["t2"], groupIds: ["tdB"] });
    const res = detectConflicts(base({}), [other], ctx);
    expect(res.map((c) => c.rule)).toEqual(["salle"]);
  });

  it("accepte des séances qui se suivent sans se chevaucher", () => {
    const other = base({ id: "o", start: at("2026-09-08", 12), end: at("2026-09-08", 14) });
    expect(detectConflicts(base({}), [other], ctx)).toEqual([]);
  });

  it("ignore la séance elle-même", () => {
    expect(detectConflicts(base({ id: "x" }), [base({ id: "x" })], ctx)).toEqual([]);
  });

  it("refuse une salle de 30 places pour un groupe de 34 (EDT-CA-15)", () => {
    const res = detectConflicts(base({ roomId: "r30", groupIds: ["promo"] }), [], ctx);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ rule: "capacite", derogable: true });
    expect(res[0]!.message).toContain("30 places pour 34 étudiants");
  });

  it("signale une réservation confirmée de la salle", () => {
    const blocked = [{ kind: "reservation" as const, label: "Conférence", start: at("2026-09-08", 11), end: at("2026-09-08", 13), roomId: "r40" }];
    const res = detectConflicts(base({}), [], { ...ctx, blocked });
    expect(res.map((c) => c.rule)).toEqual(["reservation"]);
  });

  it("signale une période bloquante du calendrier pour un groupe concerné seulement", () => {
    const blocked = [{ kind: "calendrier" as const, label: "Semaine en entreprise", start: at("2026-09-08", 0), end: at("2026-09-09", 0), groupIds: ["promo"] }];
    expect(detectConflicts(base({}), [], { ...ctx, blocked }).map((c) => c.rule)).toEqual(["calendrier"]);
    expect(detectConflicts(base({ groupIds: ["tdB"] }), [], { ...ctx, blocked }).map((c) => c.rule)).toEqual(["calendrier"]);
    const other: ConflictContext = { ...ctx, groups: { ...ctx.groups, autre: { id: "autre", name: "Autre", parentId: null, headcount: 10 } } };
    expect(detectConflicts(base({ groupIds: ["autre"] }), [], { ...other, blocked })).toEqual([]);
  });
});
