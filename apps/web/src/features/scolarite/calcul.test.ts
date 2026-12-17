import { describe, expect, it } from "vitest";
import {
  appliquerBonification,
  calculerSemestre,
  competenceValidee,
  moyenneCompetence,
  moyenneMatiere,
  proposerDecision,
  statistiques,
  type EvaluationCalcul,
  type UECalcul,
} from "./calcul";
import { REGLES_DEFAUT } from "./regles";

const ev = (id: string, matiereId: string, valeur: number | null, o: Partial<EvaluationCalcul> = {}): EvaluationCalcul => ({
  id,
  matiereId,
  poids: 1,
  bareme: 20,
  note: valeur === null ? null : { statut: "NOTE", valeur },
  ...o,
});

describe("moyenneMatiere", () => {
  it("pondère par le poids et ramène sur 20", () => {
    const r = moyenneMatiere("m", [ev("a", "m", 10, { poids: 1 }), ev("b", "m", 16, { poids: 2 })]);
    expect(r.moyenne).toBe(14);
    expect(r.provisoire).toBe(false);
  });
  it("ramène un barème différent de 20", () => {
    expect(moyenneMatiere("m", [ev("a", "m", 15, { bareme: 30 })]).moyenne).toBe(10);
  });
  it("marque provisoire une note manquante sans la compter", () => {
    const r = moyenneMatiere("m", [ev("a", "m", 12), ev("b", "m", null)]);
    expect(r.moyenne).toBe(12);
    expect(r.provisoire).toBe(true);
    expect(r.evaluationsManquantes).toBe(1);
  });
  it("compte zéro une absence, ou l'ignore selon la règle", () => {
    const evs = [ev("a", "m", 10), { ...ev("b", "m", null), note: { statut: "ABSENT", valeur: null } } as EvaluationCalcul];
    expect(moyenneMatiere("m", evs, "zero").moyenne).toBe(5);
    expect(moyenneMatiere("m", evs, "ignorer").moyenne).toBe(10);
    expect(moyenneMatiere("m", evs, "ignorer").provisoire).toBe(true);
  });
  it("exclut un dispensé sans le signaler manquant et signale un défaillant", () => {
    const disp = { ...ev("b", "m", null), note: { statut: "DISPENSE", valeur: null } } as EvaluationCalcul;
    const def = { ...ev("c", "m", null), note: { statut: "DEFAILLANT", valeur: null } } as EvaluationCalcul;
    expect(moyenneMatiere("m", [ev("a", "m", 8), disp]).provisoire).toBe(false);
    expect(moyenneMatiere("m", [ev("a", "m", 8), def]).defaillant).toBe(true);
  });
  it("une absence justifiée laisse la moyenne provisoire jusqu'au rattrapage", () => {
    const abj = { ...ev("b", "m", null), note: { statut: "ABSENT_JUSTIFIE", valeur: null } } as EvaluationCalcul;
    const m = moyenneMatiere("m", [ev("a", "m", 8), abj]);
    expect(m.provisoire).toBe(true);
    expect(m.moyenne).toBe(8);
  });
  it("renvoie null sans aucune note", () => {
    expect(moyenneMatiere("m", []).moyenne).toBeNull();
  });
});

describe("bonification", () => {
  it("respecte le plafond et 20 maximum", () => {
    expect(appliquerBonification(9.8, 0.5, 0.5)).toBe(10.3);
    expect(appliquerBonification(9.8, 2, 0.5)).toBe(10.3);
    expect(appliquerBonification(19.9, 0.5, 0.5)).toBe(20);
    expect(appliquerBonification(null, 1, 1)).toBeNull();
    expect(appliquerBonification(10, -3, 1)).toBe(10);
  });
});

const ues: UECalcul[] = [
  { id: "u1", code: "UE1", nom: "UE 1", ects: 6, competenceId: "c1", matieres: [{ matiereId: "m1", coefficient: 2 }, { matiereId: "m2", coefficient: 1 }] },
  { id: "u2", code: "UE2", nom: "UE 2", ects: 6, competenceId: "c2", matieres: [{ matiereId: "m2", coefficient: 1 }] },
];

describe("calculerSemestre", () => {
  const regles = REGLES_DEFAUT;
  it("pondère les matières par coefficient dans l'UE", () => {
    const r = calculerSemestre({ ues, evaluations: [ev("a", "m1", 12), ev("b", "m2", 6)], regles });
    expect(r.ues[0]!.moyenne).toBe(10);
    expect(r.ues[1]!.moyenne).toBe(6);
  });
  it("valide un semestre quand toutes les UE passent", () => {
    const r = calculerSemestre({ ues, evaluations: [ev("a", "m1", 12), ev("b", "m2", 11)], regles });
    expect(r.statut).toBe("VALIDE");
    expect(proposerDecision(r).code).toBe("ADM");
    expect(r.ectsAcquis).toBe(12);
  });
  it("compense une UE au-dessus du plancher si le semestre atteint le seuil", () => {
    const r = calculerSemestre({ ues, evaluations: [ev("a", "m1", 14), ev("b", "m2", 8.5)], regles });
    // UE1 = (14*2 + 8.5)/3 = 12,17 ; UE2 = 8,5 ; semestre = 10,33
    expect(r.ues[1]!.statut).toBe("COMPENSEE");
    expect(r.statut).toBe("VALIDE");
    expect(proposerDecision(r).code).toBe("CMP");
  });
  it("n'annonce aucune compensation tant que le semestre est incomplet", () => {
    const trois: UECalcul[] = [...ues, { id: "u3", code: "UE3", nom: "UE 3", ects: 6, competenceId: null, matieres: [{ matiereId: "m3", coefficient: 1 }] }];
    const r = calculerSemestre({ ues: trois, evaluations: [ev("a", "m1", 14), ev("b", "m2", 8.5)], regles });
    expect(r.ues[1]!.statut).toBe("EN_ATTENTE");
    expect(r.statut).toBe("EN_ATTENTE");
  });
  it("ne compense pas quand la compensation est désactivée", () => {
    const r = calculerSemestre({
      ues,
      evaluations: [ev("a", "m1", 14), ev("b", "m2", 8.5)],
      regles: { ...regles, compensation: { active: false, planchUE: 8 } },
    });
    expect(r.ues[1]!.statut).toBe("NON_VALIDEE");
    expect(proposerDecision(r).code).toBe("AJ");
  });
  it("ne compense pas sous le plancher", () => {
    const r = calculerSemestre({ ues, evaluations: [ev("a", "m1", 19), ev("b", "m2", 6)], regles });
    expect(r.ues[1]!.statut).toBe("NON_VALIDEE");
    expect(r.statut).toBe("NON_VALIDE");
  });
  it("reste en attente avec des notes manquantes et les liste", () => {
    const r = calculerSemestre({ ues, evaluations: [ev("a", "m1", 12)], regles, nomsMatieres: { m2: "Programmation" } });
    expect(r.statut).toBe("EN_ATTENTE");
    expect(r.bloquants.join(" ")).toContain("Programmation");
    expect(proposerDecision(r).code).toBeNull();
  });
  it("applique la bonification plafonnée avant validation", () => {
    const evs = [ev("a", "m1", 9.7), ev("b", "m2", 9.7)];
    expect(calculerSemestre({ ues, evaluations: evs, regles: { ...regles, compensation: { active: false, planchUE: 8 } } }).statut).toBe("NON_VALIDE");
    const r = calculerSemestre({ ues, evaluations: evs, regles, bonifications: { u1: 5, u2: 5 } });
    expect(r.ues[0]!.moyenne).toBe(10.2);
    expect(r.statut).toBe("VALIDE");
  });
  it("propose DEF en cas de défaillance", () => {
    const def = { ...ev("a", "m1", null), note: { statut: "DEFAILLANT", valeur: null } } as EvaluationCalcul;
    const r = calculerSemestre({ ues, evaluations: [def, ev("b", "m2", 12)], regles });
    expect(proposerDecision(r).code).toBe("DEF");
  });
});

describe("compétences", () => {
  it("moyenne par crédits et validation complète", () => {
    expect(moyenneCompetence([{ moyenne: 12, ects: 6 }, { moyenne: 8, ects: 6 }]).moyenne).toBe(10);
    expect(competenceValidee([{ moyenne: 12, ects: 6 }, { moyenne: 8, ects: 6 }], 10)).toBe(true);
    expect(competenceValidee([{ moyenne: 12, ects: 6 }, { moyenne: null, ects: 6 }], 10)).toBe(false);
  });
});

describe("statistiques", () => {
  it("calcule moyenne, médiane et écart-type", () => {
    const s = statistiques([10, 12, 14, 16])!;
    expect(s.moyenne).toBe(13);
    expect(s.mediane).toBe(13);
    expect(s.ecartType).toBe(2.24);
    expect(statistiques([])).toBeNull();
  });
});
