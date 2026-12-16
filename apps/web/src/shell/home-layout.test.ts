import { describe, expect, it } from "vitest";
import { defaultLayout, hideBlock, moveBlock, resolveLayout, shiftBlock, type BlockMeta } from "./home-layout";

const blocs: BlockMeta[] = [
  { key: "seances", title: "Séances", zone: "centre" },
  { key: "rendus", title: "Prochains rendus", zone: "centre" },
  { key: "actualites", title: "À la une", zone: "droite" },
  { key: "acces", title: "Accès rapides", zone: "gauche" },
];

describe("disposition de l'accueil", () => {
  it("range les blocs dans leur colonne d'origine par défaut", () => {
    expect(defaultLayout(blocs).zones).toEqual({ gauche: ["acces"], centre: ["seances", "rendus"], droite: ["actualites"] });
  });

  it("remplace « À la une » par « Prochains rendus » : on masque l'un et on déplace l'autre", () => {
    let l = hideBlock(defaultLayout(blocs), "actualites");
    l = moveBlock(l, "rendus", "droite", 0);
    expect(l.hidden).toEqual(["actualites"]);
    expect(l.zones.droite).toEqual(["rendus"]);
    expect(l.zones.centre).toEqual(["seances"]);
  });

  it("déplace entre colonnes à la position voulue et réaffiche un bloc masqué", () => {
    const l = moveBlock(hideBlock(defaultLayout(blocs), "acces"), "acces", "centre", 1);
    expect(l.zones.centre).toEqual(["seances", "acces", "rendus"]);
    expect(l.hidden).toEqual([]);
  });

  it("monte et descend dans la colonne, sans sortir des bornes", () => {
    const l = defaultLayout(blocs);
    expect(shiftBlock(l, "rendus", -1).zones.centre).toEqual(["rendus", "seances"]);
    expect(shiftBlock(l, "seances", -1)).toBe(l);
  });

  it("ignore les blocs disparus, les doublons, et ajoute les nouveaux blocs", () => {
    const saved = { zones: { gauche: ["fantome", "acces", "acces"], centre: ["rendus"], droite: [] }, hidden: ["actualites"] };
    const l = resolveLayout(blocs, saved);
    expect(l.zones).toEqual({ gauche: ["acces"], centre: ["rendus", "seances"], droite: [] });
    expect(l.hidden).toEqual(["actualites"]);
  });

  it("retombe sur la disposition par défaut devant une valeur illisible", () => {
    expect(resolveLayout(blocs, "n'importe quoi")).toEqual(defaultLayout(blocs));
    expect(resolveLayout(blocs, { zones: 12, hidden: "x" })).toEqual(defaultLayout(blocs));
  });
});
