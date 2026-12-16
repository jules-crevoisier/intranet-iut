import { describe, expect, it } from "vitest";
import { findModuleByPath, getModule, getNavigationModules, modules, roleLabels, roles } from "./registry";

const ids = (role: (typeof roles)[number], enabled?: Parameters<typeof getNavigationModules>[1]) => getNavigationModules(role, enabled).map((m) => m.id);

describe("registre des modules", () => {
  it("chaque module a une route unique commençant par /", () => {
    const routes = modules.map((m) => m.route);
    expect(new Set(routes).size).toBe(routes.length);
    routes.forEach((r) => expect(r.startsWith("/")).toBe(true));
  });

  it("chaque rôle a un libellé français", () => {
    roles.forEach((r) => expect(roleLabels[r].length).toBeGreaterThan(0));
    expect(roles).toEqual(expect.arrayContaining(["secretariat", "responsable-formation", "chef-departement", "direction"]));
  });

  it("l'étudiant ne voit ni l'administration ni le design system, l'administrateur voit tout", () => {
    expect(ids("etudiant")).not.toContain("administration");
    expect(ids("etudiant")).not.toContain("design");
    expect(getNavigationModules("administrateur")).toHaveLength(modules.filter((m) => m.inNav !== false).length);
  });

  it("le design system est réservé à l'administrateur", () => {
    roles.filter((r) => r !== "administrateur").forEach((r) => expect(ids(r)).not.toContain("design"));
    expect(ids("administrateur")).toContain("design");
  });

  it("la scolarité est ouverte aux enseignants, au secrétariat et aux responsables", () => {
    for (const r of ["enseignant", "secretariat", "responsable-formation", "chef-departement"] as const) expect(ids(r)).toContain("scolarite");
  });

  it("l'administration est ouverte au responsable EDT et au chef de département, pas aux enseignants", () => {
    expect(ids("responsable-edt")).toContain("administration");
    expect(ids("chef-departement")).toContain("administration");
    expect(ids("enseignant")).not.toContain("administration");
  });

  it("le prévisionnel est ouvert au responsable de formation et au chef de département", () => {
    expect(ids("responsable-formation")).toContain("previsionnel");
    expect(ids("chef-departement")).toContain("previsionnel");
    expect(ids("secretariat")).not.toContain("previsionnel");
  });

  it("un module désactivé disparaît de la navigation de tous les rôles", () => {
    const original = modules[0].enabled;
    (modules[0] as { enabled: boolean }).enabled = false;
    try {
      roles.forEach((r) => expect(ids(r)).not.toContain(modules[0].id));
    } finally {
      (modules[0] as { enabled: boolean }).enabled = original;
    }
  });

  it("les modules désactivés en base disparaissent de la navigation, les autres restent", () => {
    const sansMateriel = modules.map((m) => m.id).filter((id) => id !== "materiel");
    expect(ids("etudiant", sansMateriel)).not.toContain("materiel");
    expect(ids("etudiant", sansMateriel)).toContain("cours");
    // Base inconnue (null) ou absente : le registre statique décide seul.
    expect(ids("etudiant", null)).toContain("materiel");
    expect(ids("etudiant")).toContain("materiel");
  });

  it("retrouve le module d'une route, sous-pages comprises", () => {
    expect(findModuleByPath("/materiel/emprunts/abc")?.id).toBe("materiel");
    expect(findModuleByPath("/design")?.id).toBe("design");
    expect(findModuleByPath("/")).toBeUndefined();
    expect(findModuleByPath("/materielle")).toBeUndefined();
    expect(getModule("scolarite").dbKeys).toEqual(["SCOLARITE"]);
  });
});
