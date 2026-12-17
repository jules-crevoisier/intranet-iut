import { describe, expect, it } from "vitest";
import { decalerDate, planifierDuplication, validerOuverture, type DonneesSource, type OptionsDuplication } from "./duplication-annee";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
const genId = () => `n${++n}`;

const source: DonneesSource = {
  annee: { id: "a1", label: "2026-2027", startsOn: d("2026-09-01"), endsOn: d("2027-08-31") },
  periodes: [
    { id: "p1", code: "S1", number: 1, startsOn: d("2026-09-01"), endsOn: d("2027-01-31") },
    { id: "p2", code: "S2", number: 2, startsOn: d("2027-02-01"), endsOn: d("2027-06-30") },
  ],
  evenements: [
    { id: "e1", kind: "FERIE", title: "Armistice", startsOn: d("2026-11-11"), endsOn: d("2026-11-11"), scopeId: null, groupId: null, blocksSessions: true },
    { id: "e2", kind: "SEMAINE_ENTREPRISE", title: "Semaine en entreprise", startsOn: d("2026-10-12"), endsOn: d("2026-10-16"), scopeId: "mmi", groupId: "g1", blocksSessions: false },
    { id: "e3", kind: "AUTRE", title: "Hors année", startsOn: d("2026-08-20"), endsOn: d("2026-08-21"), scopeId: null, groupId: null, blocksSessions: true },
  ],
  groupes: [
    { id: "g3", departmentId: "mmi", programId: "pr", parentId: "g2", kind: "TP", name: "TP1", capacity: 15 },
    { id: "g1", departmentId: "mmi", programId: "pr", parentId: null, kind: "PROMOTION", name: "MMI1", capacity: 90 },
    { id: "g2", departmentId: "mmi", programId: "pr", parentId: "g1", kind: "TD", name: "TD1", capacity: 30 },
  ],
  matieres: [{ id: "c1", departmentId: "mmi", programId: "pr", periodId: "p1", code: "R1.01", title: "Intégration web", hoursCm: 4, hoursTd: 10, hoursTp: 18, hoursPtut: 0, sessionMinutes: 90, groupsTd: 3, groupsTp: 6 }],
  ues: [{ id: "u1", programId: "pr", periodId: "p1", competencyId: null, code: "BC4", name: "Développer", ects: 10 }],
  coefficients: [{ courseId: "c1", teachingUnitId: "u1", coefficient: 12 }],
};
const cible = { label: "2027-2028", startsOn: d("2027-09-01"), endsOn: d("2028-08-31") };
const tout: OptionsDuplication = { periodes: true, calendrier: true, groupes: true, maquette: true };

describe("décalage de dates", () => {
  it("décale d'un an et ramène le 29 février au 28", () => {
    expect(decalerDate(d("2026-11-11"), 1)).toEqual(d("2027-11-11"));
    expect(decalerDate(d("2028-02-29"), 1)).toEqual(d("2029-02-28"));
    expect(decalerDate(d("2028-02-29"), 4)).toEqual(d("2032-02-29"));
  });
});

describe("duplication d'année (REF-CA-05)", () => {
  const plan = planifierDuplication(source, cible, tout, genId);

  it("décale périodes et événements d'un an sans toucher à la source", () => {
    expect(plan.decalageAnnees).toBe(1);
    expect(plan.periodes.map((p) => p.startsOn)).toEqual([d("2027-09-01"), d("2028-02-01")]);
    expect(plan.evenements.find((e) => e.title === "Armistice")!.startsOn).toEqual(d("2027-11-11"));
    expect(source.periodes[0]!.startsOn).toEqual(d("2026-09-01"));
    expect(source.annee.label).toBe("2026-2027");
  });

  it("rattache les groupes à leurs nouveaux parents, dans l'ordre promotion, TD, TP", () => {
    expect(plan.groupes.map((g) => g.kind)).toEqual(["PROMOTION", "TD", "TP"]);
    const promo = plan.groupes[0]!;
    const td = plan.groupes[1]!;
    expect(td.parentId).toBe(promo.id);
    expect(plan.groupes[2]!.parentId).toBe(td.id);
    expect(promo.id).not.toBe("g1");
  });

  it("remappe le groupe d'une semaine en entreprise et les coefficients", () => {
    const ent = plan.evenements.find((e) => e.kind === "SEMAINE_ENTREPRISE")!;
    expect(ent.groupId).toBe(plan.groupes[0]!.id);
    expect(plan.coefficients[0]!.courseId).toBe(plan.matieres[0]!.id);
    expect(plan.coefficients[0]!.teachingUnitId).toBe(plan.ues[0]!.id);
    expect(plan.matieres[0]!.periodId).toBe(plan.periodes[0]!.id);
  });

  it("crée les matières en brouillon et ne porte aucune donnée de personnes", () => {
    expect(plan.matieres[0]!.status).toBe("BROUILLON");
    expect(Object.keys(plan)).not.toContain("inscriptions");
    expect(plan.rapport.notes.join(" ")).toContain("étudiants");
  });

  it("liste dans le rapport tout élément non dupliqué avec son motif", () => {
    expect(plan.rapport.ignores).toHaveLength(1);
    expect(plan.rapport.ignores[0]!.element).toContain("Hors année");
    expect(plan.rapport.ignores[0]!.motif).toContain("sort de l’année");
    expect(plan.rapport.crees["Événements du calendrier"]).toBe(2);
  });

  it("ignore un événement lié à un groupe non dupliqué", () => {
    const p = planifierDuplication(source, cible, { ...tout, groupes: false, maquette: false }, genId);
    expect(p.evenements.map((e) => e.title)).toEqual(["Armistice"]);
    expect(p.rapport.ignores.some((i) => i.motif.includes("groupe"))).toBe(true);
  });
});

describe("validation d'ouverture", () => {
  const exist = [{ label: "2026-2027", startsOn: d("2026-09-01"), endsOn: d("2027-08-31") }];
  const src = { id: "a1", startsOn: d("2026-09-01") };
  it("accepte une ouverture correcte", () => {
    expect(validerOuverture(src, cible, tout, exist)).toEqual([]);
  });
  it("refuse un libellé existant, un chevauchement et une fin avant le début", () => {
    const e = validerOuverture(src, { label: "2026-2027", startsOn: d("2027-06-01"), endsOn: d("2027-05-01") }, tout, exist).join(" ");
    expect(e).toContain("existe déjà");
    expect(e).toContain("chevauchent");
    expect(e).toContain("doit suivre");
  });
  it("refuse la maquette sans les périodes", () => {
    expect(validerOuverture(src, cible, { ...tout, periodes: false }, exist).join(" ")).toContain("périodes");
  });
});
