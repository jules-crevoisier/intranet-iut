import { describe, expect, it } from "vitest";
import { ancestors, buildTree, changedPages, flattenTree, moveToParent, moveWithinParent, neighbours, uniqueSlug, type TreePage } from "./tree";

const pages: TreePage[] = [
  { id: "a", parentId: null, position: 0, title: "A" },
  { id: "b", parentId: null, position: 1, title: "B" },
  { id: "b1", parentId: "b", position: 0, title: "B1" },
  { id: "b2", parentId: "b", position: 1, title: "B2" },
  { id: "c", parentId: null, position: 2, title: "C" },
];

describe("arbre de pages", () => {
  it("ordonne en profondeur et donne précédent / suivant", () => {
    const tree = buildTree(pages);
    expect(flattenTree(tree).map((n) => n.id)).toEqual(["a", "b", "b1", "b2", "c"]);
    const { prev, next } = neighbours(tree, "b2");
    expect(prev?.id).toBe("b1");
    expect(next?.id).toBe("c");
  });

  it("écarte les pages dont le parent est invisible", () => {
    expect(flattenTree(buildTree(pages.filter((p) => p.id !== "b"))).map((n) => n.id)).toEqual(["a", "c"]);
  });

  it("monte et descend parmi les frères, sans sortir de la liste", () => {
    const down = moveWithinParent(pages, "a", 1)!;
    expect(flattenTree(buildTree(down)).map((n) => n.id)).toEqual(["b", "b1", "b2", "a", "c"]);
    expect(moveWithinParent(pages, "a", -1)).toBeNull();
    expect(moveWithinParent(pages, "c", 1)).toBeNull();
    expect(changedPages(pages, down).map((p) => p.id).sort()).toEqual(["a", "b"]);
  });

  it("déplace vers un autre parent, renumérote et refuse les cycles", () => {
    const moved = moveToParent(pages, "a", "b")!;
    expect(moved.find((p) => p.id === "a")).toMatchObject({ parentId: "b", position: 2 });
    expect(moved.find((p) => p.id === "b")!.position).toBe(0);
    expect(moveToParent(pages, "b", "b1")).toBeNull();
    expect(moveToParent(pages, "b", "b")).toBeNull();
    expect(moveToParent(pages, "a", null)).toBeNull();
  });

  it("calcule le chemin d'ancêtres et des slugs uniques", () => {
    expect(ancestors(pages, "b2").map((p) => p.id)).toEqual(["b", "b2"]);
    expect(uniqueSlug("Série d’exercices", ["serie-d-exercices"])).toBe("serie-d-exercices-2");
    expect(uniqueSlug("Cours", [])).toBe("cours");
  });
});
