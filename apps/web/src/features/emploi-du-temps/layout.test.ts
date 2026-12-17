import { describe, expect, it } from "vitest";
import { layoutLanes } from "./layout";

const s = (id: string, startMinute: number, endMinute: number) => ({ id, startMinute, endMinute });

describe("layoutLanes", () => {
  it("laisse une séance seule sur toute la largeur", () => {
    const r = layoutLanes([s("a", 480, 570)]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ lane: 0, lanes: 1 });
  });

  it("place deux séances simultanées côte à côte", () => {
    const r = layoutLanes([s("a", 480, 570), s("b", 480, 570)]);
    expect(r.map((p) => [p.lane, p.lanes])).toEqual([[0, 2], [1, 2]]);
  });

  it("ne mélange pas des séances successives", () => {
    const r = layoutLanes([s("a", 480, 570), s("b", 570, 660)]);
    expect(r.map((p) => p.lanes)).toEqual([1, 1]);
  });

  it("réutilise une colonne libre dans un même groupe de chevauchements", () => {
    const r = layoutLanes([s("a", 480, 660), s("b", 480, 570), s("c", 570, 660)]);
    const byId = Object.fromEntries(r.map((p) => [p.item.id, p]));
    expect(byId.a!.lanes).toBe(2);
    expect(byId.c!.lane).toBe(byId.b!.lane);
  });
});
