import { describe, expect, it } from "vitest";
import { getNavigationModules, modules, roles } from "./registry";

describe("registre des modules", () => {
  it("chaque module a une route unique commençant par /", () => {
    const routes = modules.map((m) => m.route);
    expect(new Set(routes).size).toBe(routes.length);
    routes.forEach((r) => expect(r.startsWith("/")).toBe(true));
  });

  it("l'étudiant ne voit pas l'administration, l'administrateur voit tout", () => {
    expect(getNavigationModules("etudiant").map((m) => m.id)).not.toContain("administration");
    expect(getNavigationModules("administrateur")).toHaveLength(modules.length);
  });

  it("un module désactivé disparaît de la navigation de tous les rôles", () => {
    const original = modules[0].enabled;
    (modules[0] as { enabled: boolean }).enabled = false;
    try {
      roles.forEach((r) => expect(getNavigationModules(r).map((m) => m.id)).not.toContain(modules[0].id));
    } finally {
      (modules[0] as { enabled: boolean }).enabled = original;
    }
  });
});
