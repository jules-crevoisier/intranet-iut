import { describe, expect, it } from "vitest";
import { checkCourse, issueHref, lockBlockers, type QualityCourse } from "./quality";

const base: QualityCourse = {
  id: "c1", code: "R1.01", title: "Intégration web", inactive: false,
  hours: { CM: 3, TD: 3, TP: 0, PTUT: 0 }, sessionMinutes: 90, groupsTd: 2, groupsTp: 1,
  staff: [{ teacherId: "t1", lead: true, hours: { CM: 3, TD: 3, TP: 0, PTUT: 0 } }],
  progression: { count: 4, minutes: 360 }, coefficientCount: 1,
};

describe("contrôle qualité", () => {
  it("ne signale rien pour une matière cohérente", () => {
    expect(checkCourse(base)).toEqual([]);
  });
  it("signale une matière sans responsable avec un lien vers l'équipe (PRE-CA-10)", () => {
    const issues = checkCourse({ ...base, staff: [{ teacherId: "t1", lead: false, hours: base.hours }] });
    const i = issues.find((x) => x.code === "NO_LEAD")!;
    expect(i.message).toContain("R1.01 – Intégration web");
    expect(issueHref(i)).toBe("/previsionnel/matieres/c1?onglet=equipe");
  });
  it("signale une progression absente ou de durée différente", () => {
    expect(checkCourse({ ...base, progression: { count: 0, minutes: 0 } }).map((i) => i.code)).toContain("NO_PROGRESSION");
    const gap = checkCourse({ ...base, progression: { count: 2, minutes: 180 } }).find((i) => i.code === "PROGRESSION_VOLUME")!;
    expect(gap.message).toContain("manquantes");
  });
  it("signale l'écart de répartition en heures (PRE-CA-01)", () => {
    const issues = checkCourse({ ...base, staff: [{ teacherId: "t1", lead: true, hours: { CM: 3, TD: 1.5, TP: 0, PTUT: 0 } }] });
    expect(issues.find((i) => i.code === "STAFF_VOLUME")!.message).toContain("TD");
  });
  it("ignore les matières hors service", () => {
    expect(checkCourse({ ...base, inactive: true, staff: [] })).toEqual([]);
  });
  it("sépare les bloquants de verrouillage", () => {
    const issues = checkCourse({ ...base, staff: [], coefficientCount: 0 });
    expect(lockBlockers(issues).map((i) => i.code)).toEqual(expect.arrayContaining(["NO_LEAD", "NO_COEFFICIENT"]));
  });
});
