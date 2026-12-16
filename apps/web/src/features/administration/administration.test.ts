import { describe, expect, it } from "vitest";
import { chevauchements, semaineCivile, semaineFormation } from "./calendrier";
import { chaineVersRacine, dependancesManquantes, dependantsActifs, etatModule, type EntreeModule } from "./modules-etat";
import { analyserCreneaux, analyserRegles, analyserVocabulaire } from "./parametres";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("calendrier", () => {
  it("numérote les semaines civiles et de formation", () => {
    expect(semaineCivile(d("2026-09-01"))).toBe(36);
    expect(semaineCivile(d("2027-01-01"))).toBe(53);
    expect(semaineFormation(d("2026-09-01"), d("2026-09-01"))).toBe(1);
    expect(semaineFormation(d("2026-09-08"), d("2026-09-01"))).toBe(2);
  });
  it("REF-CA-07 : détecte deux vacances qui se chevauchent dans la même portée", () => {
    const base = { kind: "VACANCES", scopeId: null, groupId: null };
    const exist = [{ ...base, title: "Noël", startsOn: d("2026-12-19"), endsOn: d("2027-01-03") }];
    expect(chevauchements({ ...base, title: "Nouvel an", startsOn: d("2027-01-03"), endsOn: d("2027-01-05") }, exist)).toHaveLength(1);
    expect(chevauchements({ ...base, title: "Hiver", startsOn: d("2027-02-01"), endsOn: d("2027-02-07") }, exist)).toHaveLength(0);
    expect(chevauchements({ ...base, kind: "FERIE", title: "1er janvier", startsOn: d("2027-01-01"), endsOn: d("2027-01-01") }, exist)).toHaveLength(0);
    expect(chevauchements({ ...base, scopeId: "mmi", title: "Local", startsOn: d("2026-12-20"), endsOn: d("2026-12-21") }, exist)).toHaveLength(0);
  });
});

describe("modules par nœud", () => {
  const parents = new Map<string, string | null>([["etab", null], ["iut", "etab"], ["info", "iut"], ["mmi", "iut"]]);
  const entrees: EntreeModule[] = [
    { scopeId: "etab", module: "REFERENTIEL", enabled: true },
    { scopeId: "etab", module: "PREVISIONNEL", enabled: true },
    { scopeId: "etab", module: "EMPLOI_DU_TEMPS", enabled: true },
    { scopeId: "etab", module: "MATERIEL", enabled: true },
    { scopeId: "info", module: "MATERIEL", enabled: false },
  ];
  it("hérite de l'établissement sauf entrée explicite", () => {
    const chaineMmi = chaineVersRacine("mmi", parents);
    const chaineInfo = chaineVersRacine("info", parents);
    expect(chaineMmi).toEqual(["mmi", "iut", "etab"]);
    expect(etatModule(chaineMmi, "MATERIEL", entrees)).toEqual({ actif: true, definiPar: "etab", herite: true });
    expect(etatModule(chaineInfo, "MATERIEL", entrees)).toEqual({ actif: false, definiPar: "info", herite: false });
    expect(etatModule(chaineMmi, "SALLES", entrees).actif).toBe(false);
  });
  it("signale les dépendances manquantes et les dépendants actifs", () => {
    const ch = chaineVersRacine("mmi", parents);
    expect(dependancesManquantes(ch, "EMPLOI_DU_TEMPS", [])).toEqual(["REFERENTIEL", "PREVISIONNEL"]);
    expect(dependancesManquantes(ch, "EMPLOI_DU_TEMPS", entrees)).toEqual([]);
    expect(dependantsActifs(ch, "PREVISIONNEL", entrees)).toEqual(["EMPLOI_DU_TEMPS"]);
  });
});

describe("paramètres", () => {
  it("analyse la grille de créneaux", () => {
    const ok = analyserCreneaux("M1 08:00-09:30\nM2 09:45-11:15");
    expect(ok.valeur).toEqual([{ label: "M1", start: 480, end: 570 }, { label: "M2", start: 585, end: 675 }]);
    expect(analyserCreneaux("M1 08:00-09:30\nM2 09:00-10:00").erreurs.join(" ")).toContain("chevauchent");
    expect(analyserCreneaux("M1 8h-9h").erreurs[0]).toContain("Ligne 1");
    expect(analyserCreneaux("M1 10:00-09:00").erreurs[0]).toContain("fin");
  });
  it("analyse le vocabulaire et les règles", () => {
    expect(analyserVocabulaire("course = Ressource\ngroup = Groupe").valeur).toEqual({ course: "Ressource", group: "Groupe" });
    expect(analyserVocabulaire("pas de signe").erreurs).toHaveLength(1);
    expect(analyserRegles({ constraintDeadlineDays: "21", maxHoursPerDay: "8", lunchBreakMinutes: "60", defaultSessionMinutes: "90" }).valeur?.maxHoursPerDay).toBe(8);
    expect(analyserRegles({ constraintDeadlineDays: "x", maxHoursPerDay: "8", lunchBreakMinutes: "60", defaultSessionMinutes: "90" }).erreurs).toHaveLength(1);
  });
});
