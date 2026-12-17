import { describe, expect, it } from "vitest";
import { planDuplication, type SourcePage } from "./duplication";

const page = (id: string, parentId: string | null, position: number, title: string, extra: Partial<SourcePage> = {}): SourcePage => ({
  id,
  parentId,
  position,
  title,
  slug: title.toLowerCase().replace(/\W+/g, "-"),
  contentMd: `Contenu de ${title}`,
  visibility: "INSCRITS",
  published: true,
  ...extra,
});

const source: SourcePage[] = [
  page("c2", null, 1, "Chapitre 2"),
  page("p1", "c1", 1, "Exercices"),
  page("c1", null, 0, "Chapitre 1"),
  page("corr", null, 2, "Corrigés (enseignants)", { visibility: "ENSEIGNANTS" }),
  page("corr-sub", "corr", 0, "Détail du TD"),
  page("c1a", "c1", 0, "Cours"),
];

describe("planDuplication", () => {
  it("copie toutes les pages, parents avant enfants, dans l'ordre de lecture (COU-CA-03)", () => {
    const plan = planDuplication(source, "tout");
    expect(plan).toHaveLength(source.length);
    const seen = new Set<string>();
    for (const p of plan) {
      if (p.parentTempId) expect(seen.has(p.parentTempId)).toBe(true);
      seen.add(p.tempId);
    }
    expect(plan.map((p) => p.sourceId)).toEqual(["c1", "c1a", "p1", "c2", "corr", "corr-sub"]);
  });

  it("ne modifie jamais la source", () => {
    const before = JSON.stringify(source);
    planDuplication(source, "tout");
    planDuplication(source, "structure");
    planDuplication(source, "sans-corriges");
    expect(JSON.stringify(source)).toBe(before);
  });

  it("n'expose aucun état publié : l'appelant crée tout en brouillon", () => {
    for (const p of planDuplication(source, "tout")) expect(p).not.toHaveProperty("published");
  });

  it("structure seule : mêmes titres et arborescence, contenu vide", () => {
    const plan = planDuplication(source, "structure");
    expect(plan).toHaveLength(source.length);
    expect(plan.every((p) => p.contentMd === "")).toBe(true);
    expect(plan.map((p) => p.title)).toContain("Exercices");
  });

  it("sans corrigés : écarte les pages « corrigé » et leurs sous-pages", () => {
    const plan = planDuplication(source, "sans-corriges");
    expect(plan.map((p) => p.sourceId)).toEqual(["c1", "c1a", "p1", "c2"]);
  });

  it("conserve la visibilité réservée à l'équipe", () => {
    const plan = planDuplication(source, "tout");
    expect(plan.find((p) => p.sourceId === "corr")!.visibility).toBe("ENSEIGNANTS");
  });

  it("écarte une page dont le parent est absent plutôt que de la rattacher à la racine", () => {
    const plan = planDuplication([page("a", "inconnu", 0, "Orpheline"), page("b", null, 1, "Racine")], "tout");
    expect(plan.map((p) => p.sourceId)).toEqual(["b"]);
  });

  it("espace vide : plan vide", () => {
    expect(planDuplication([], "tout")).toEqual([]);
  });
});
