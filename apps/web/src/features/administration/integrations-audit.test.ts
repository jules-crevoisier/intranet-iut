import { describe, expect, it } from "vitest";
import { cellulesCsv, construireCsv, lireFiltreAudit } from "./audit-filtre";
import { departementImpose, peutAcceder } from "./droits";
import { analyserConfig, analyserReferenceSecret, configVersTexte } from "./integrations";

describe("droits du référentiel de département", () => {
  it("accepte le chef de département et le responsable EDT pour le référentiel, pas pour l'audit ni les intégrations", () => {
    for (const role of ["chef-departement", "responsable-edt"]) {
      expect(peutAcceder(role, "salles")).toBe(true);
      expect(peutAcceder(role, "groupes")).toBe(true);
      expect(peutAcceder(role, "calendrier")).toBe(true);
      expect(peutAcceder(role, "audit")).toBe(false);
      expect(peutAcceder(role, "integrations")).toBe(false);
      expect(departementImpose(role, "dep-1")).toBe("dep-1");
    }
    expect(peutAcceder("administrateur", "integrations")).toBe(true);
    expect(departementImpose("administrateur", "dep-1")).toBeNull();
    expect(peutAcceder("gestionnaire", "salles")).toBe(false);
  });
});

describe("intégrations : aucun secret en clair", () => {
  it("accepte une variable d'environnement ou un identifiant de coffre, refuse le reste", () => {
    expect(analyserReferenceSecret("CAS_CLIENT_SECRET").valeur).toBe("CAS_CLIENT_SECRET");
    expect(analyserReferenceSecret("vault:nexus/cas").valeur).toBe("vault:nexus/cas");
    expect(analyserReferenceSecret("").valeur).toBeNull();
    expect(analyserReferenceSecret("motDePasse123!").erreur).toContain("Ne saisissez jamais");
    expect(analyserReferenceSecret("a b c").erreur).toBeDefined();
  });
  it("refuse les clés de configuration qui évoquent un secret", () => {
    expect(analyserConfig("url = https://cas.demo.invalid\ndelai = 120").valeur).toEqual({ url: "https://cas.demo.invalid", delai: 120 });
    expect(analyserConfig("password = abc").erreurs[0]).toContain("secret");
    expect(analyserConfig("apiKey = abc").erreurs[0]).toContain("secret");
    expect(analyserConfig("mauvais format").erreurs[0]).toContain("Ligne 1");
  });
  it("conserve les types à l'aller-retour", () => {
    const cfg = { url: "https://x.invalid", delaiMaxSecondes: 120, actif: true, attributs: { identifiant: "uid" } };
    expect(analyserConfig(configVersTexte(cfg)).valeur).toEqual(cfg);
  });
});

describe("journal d'audit : filtres et export CSV", () => {
  it("lit les filtres et borne la période au jour de Paris", () => {
    const f = lireFiltreAudit({ action: " room ", entite: "Room", du: "2026-12-01", au: "2026-12-31" });
    expect(f.condition.action).toEqual({ contains: "room", mode: "insensitive" });
    expect(f.condition.entityType).toBe("Room");
    expect(f.condition.createdAt?.gte?.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(f.condition.createdAt?.lt?.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(lireFiltreAudit({ entite: "tous" }).condition).toEqual({});
  });
  it("échappe les guillemets, les séparateurs et neutralise les formules", () => {
    expect(cellulesCsv('dit "oui"; puis non')).toBe('"dit ""oui""; puis non"');
    expect(cellulesCsv("=SOMME(A1)")).toBe("'=SOMME(A1)");
    expect(cellulesCsv(null)).toBe("");
    expect(cellulesCsv({ a: 1 })).toBe('"{""a"":1}"');
  });
  it("produit un CSV avec BOM et lignes CRLF", () => {
    const csv = construireCsv(["A", "B"], [["1", "x;y"]]);
    expect(csv.startsWith("﻿A;B\r\n")).toBe(true);
    expect(csv).toContain('1;"x;y"\r\n');
  });
});
