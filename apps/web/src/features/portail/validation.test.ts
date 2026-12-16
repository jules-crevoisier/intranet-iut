import { describe, expect, it } from "vitest";
import { analyserAnnonce, analyserLien, deplacer } from "./validation";

const form = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

describe("analyserAnnonce", () => {
  const base = { title: "Fermeture de fin d’année", body: "Le bâtiment ferme le 19 décembre.", authorLabel: "Direction" };
  it("accepte une annonce valide", () => {
    const r = analyserAnnonce(form({ ...base, audience: ["ETUDIANT"], pinned: "on", scopeId: "tous" }));
    expect(r.ok && r.valeur.audience).toEqual(["ETUDIANT"]);
    expect(r.ok && r.valeur.pinned).toBe(true);
    expect(r.ok && r.valeur.scopeId).toBeNull();
  });
  it("refuse titre vide, public inconnu et dates incohérentes", () => {
    const r = analyserAnnonce(form({ ...base, title: "", audience: ["PIRATE"], publieLe: "2026-12-10", expireLe: "2026-12-01" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erreurs.length).toBe(3);
  });
});

describe("analyserLien", () => {
  it("refuse une adresse dangereuse", () => {
    expect(analyserLien(form({ label: "Test", url: "javascript:alert(1)" })).ok).toBe(false);
  });
  it("accepte un lien externe et un lien interne", () => {
    expect(analyserLien(form({ label: "Moodle", url: "https://moodle.example.org" })).ok).toBe(true);
    expect(analyserLien(form({ label: "Salles", url: "/salles", description: "Réserver" })).ok).toBe(true);
  });
});

describe("deplacer", () => {
  it("échange avec le voisin et reste en place aux extrémités", () => {
    expect(deplacer(["a", "b", "c"], "b", "haut")).toEqual(["b", "a", "c"]);
    expect(deplacer(["a", "b", "c"], "a", "haut")).toEqual(["a", "b", "c"]);
    expect(deplacer(["a", "b", "c"], "c", "bas")).toEqual(["a", "b", "c"]);
  });

  it("retient les groupes ciblés sans doublon", () => {
    const f = form({ title: "Fermeture de fin d’année", body: "Le bâtiment ferme le 19 décembre.", authorLabel: "Direction" });
    f.append("groupIds", "g1");
    f.append("groupIds", "g1");
    f.append("groupIds", "g2");
    const r = analyserAnnonce(f);
    expect(r.ok && r.valeur.groupIds).toEqual(["g1", "g2"]);
  });
});
