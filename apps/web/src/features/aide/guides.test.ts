import { describe, expect, it } from "vitest";
import { GUIDES, guidePour } from "./guides";

describe("guides d'utilisation", () => {
  it("choisit le guide de la section affichée", () => {
    expect(guidePour("/materiel/gestion").id).toBe("materiel");
    expect(guidePour("/scolarite/jury").id).toBe("scolarite");
    expect(guidePour("/emploi-du-temps/mois").id).toBe("emploi-du-temps");
    expect(guidePour("/").id).toBe("accueil");
  });
  it("retombe sur l'accueil pour une route inconnue", () => {
    expect(guidePour("/inconnu").id).toBe("accueil");
  });
  it("donne à chaque guide au moins une tâche avec des étapes", () => {
    for (const g of GUIDES) {
      expect(g.taches.length).toBeGreaterThan(0);
      for (const t of g.taches) expect(t.etapes.length).toBeGreaterThan(0);
    }
  });
});
