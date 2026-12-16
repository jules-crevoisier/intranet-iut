import { describe, expect, it } from "vitest";
import { countTeachingWeeks, DEFAULT_GRID, estimateImpact, parseGrid, type ImpactConstraint, type Thresholds } from "./impact";

const thresholds: Thresholds = { twoLevels: true, seuilHeures: 6, seuilPourcent: 25, seuilJoursEntiers: 1 };
const base: ImpactConstraint = {
  kind: "INDISPONIBILITE", recurrence: "HEBDOMADAIRE", weekdays: [3], startMinute: null, endMinute: null, value: null, startsOn: null, endsOn: null,
};
const courses = [
  { courseId: "a", code: "R1.01", title: "Intégration web", sessions: 24 },
  { courseId: "b", code: "R1.09", title: "Algorithmique et programmation", sessions: 16 },
  { courseId: "c", code: "R1.05", title: "Anglais", sessions: 2 },
];
const run = (c: Partial<ImpactConstraint>, extra: Partial<Parameters<typeof estimateImpact>[0]> = {}) =>
  estimateImpact({ constraint: { ...base, ...c }, grid: DEFAULT_GRID, weeks: 16, periodWeeks: 16, courses, thresholds, ...extra });

describe("estimation d'impact", () => {
  it("« aucun cours le mercredi » retire 5 créneaux par semaine et dépasse le seuil", () => {
    const r = run({});
    expect(r.slotsLostPerWeek).toBe(5);
    expect(r.slotsLostTotal).toBe(80);
    expect(r.hoursLostPerWeek).toBe(7.5);
    expect(r.percent).toBe(20);
    expect(r.fullDays).toBe(1);
    expect(r.overThreshold).toBe(true);
    expect(r.thresholdReasons.join(" ")).toContain("jour entier");
    expect(r.courses.map((c) => c.code)).toContain("R1.01");
    expect(r.summary).toContain("instruite par le chef de département");
  });

  it("un mercredi après-midi seulement reste sous le seuil", () => {
    const r = run({ startMinute: 840, endMinute: 1035 });
    expect(r.slotsLostPerWeek).toBe(2);
    expect(r.hoursLostPerWeek).toBe(3);
    expect(r.fullDays).toBe(0);
    expect(r.overThreshold).toBe(false);
  });

  it("mardi matin : 3 créneaux, chevauchement partiel compté", () => {
    const r = run({ weekdays: [2], startMinute: 480, endMinute: 600 });
    expect(r.slotsLostPerWeek).toBe(2);
  });

  it("aucun seuil en circuit à un niveau", () => {
    expect(run({}, { thresholds: { ...thresholds, twoLevels: false } }).overThreshold).toBe(false);
  });

  it("une indisponibilité ponctuelle d'une semaine se compte sur les dates", () => {
    const r = run({ recurrence: "PONCTUELLE", weekdays: [], startsOn: new Date("2026-09-14"), endsOn: new Date("2026-09-18") });
    expect(r.slotsLostTotal).toBe(25);
    expect(r.fullDays).toBe(5);
    expect(r.percent).toBe(6.3);
  });

  it("plafond d'heures par jour : au plus 3 h retire les 3 derniers créneaux de chaque jour", () => {
    const r = run({ kind: "MAX_HEURES_JOUR", weekdays: [], value: 3 });
    expect(r.slotsLostPerWeek).toBe(15);
    expect(r.percent).toBe(60);
    expect(r.risk).toBe("ELEVE");
  });

  it("plafond de jours par semaine : trois jours retirent deux jours entiers", () => {
    const r = run({ kind: "MAX_JOURS_SEMAINE", weekdays: [], value: 3 });
    expect(r.fullDays).toBe(2);
    expect(r.slotsLostPerWeek).toBe(10);
  });

  it("le cumul avec les contraintes acceptées augmente le risque sans compter deux fois un créneau", () => {
    const seul = run({});
    const cumul = run({}, { otherCells: ["3-0", "3-1", "1-0", "1-1", "1-2", "1-3", "1-4"] });
    expect(cumul.slotsLostTotal).toBe(seul.slotsLostTotal);
    expect(cumul.riskReasons.join(" ")).toContain("Cumulé");
  });

  it("un type non calculable le dit", () => {
    const r = run({ kind: "AUTRE", weekdays: [] });
    expect(r.computable).toBe(false);
    expect(r.summary).toContain("ne peut pas être calculé");
  });

  it("risque faible quand presque rien n'est retiré", () => {
    const r = run({ weekdays: [1], startMinute: 480, endMinute: 570 });
    expect(r.risk).toBe("FAIBLE");
    expect(r.overThreshold).toBe(false);
  });
});

describe("semaines d'enseignement et grille", () => {
  it("compte les semaines du 1er septembre au 31 janvier hors vacances", () => {
    const all = countTeachingWeeks(new Date("2026-09-01"), new Date("2027-01-31"));
    const sans = countTeachingWeeks(new Date("2026-09-01"), new Date("2027-01-31"), [{ startsOn: new Date("2026-10-26"), endsOn: new Date("2026-10-30") }]);
    expect(all - sans).toBe(1);
  });
  it("retombe sur la grille par défaut quand le réglage est invalide", () => {
    expect(parseGrid(null)).toBe(DEFAULT_GRID);
    expect(parseGrid([{ label: "X", start: 600, end: 500 }])).toBe(DEFAULT_GRID);
    expect(parseGrid([{ label: "X", start: 480, end: 570 }]).slots).toHaveLength(1);
  });
});
