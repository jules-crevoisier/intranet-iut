import { describe, expect, it } from "vitest";
import { analyserImport, erreurNote, lireNombre } from "./csv";
import { appelModifiable, compteurs, cleStockage, dateLimiteDepot, depotEnRetard, erreurPiece, erreurRetard, minutesAbsence } from "./absences";
import { aTiersTemps, amenagementsValides, dateParis, detecterConflits, dureeMajoree, majorationTemps, rattrapageRecevable, type Amenagement } from "./examens";
import { codesJuryVersTexte, motifsVersTexte, normaliserRegles, REGLES_DEFAUT, texteVersCodesJury, texteVersMotifs } from "./regles";
import * as p from "./permissions";

describe("import de notes", () => {
  it("lit les virgules décimales, les statuts et ignore l'en-tête", () => {
    const { lignes, erreurs } = analyserImport("numéro;note;commentaire\nE001;12,5;bien\nE002;ABS\nE003;\nE004;DEF", 20);
    expect(erreurs).toEqual([]);
    expect(lignes.map((l) => [l.numero, l.statut, l.valeur])).toEqual([
      ["E001", "NOTE", 12.5],
      ["E002", "ABSENT", null],
      ["E003", "ATTENTE", null],
      ["E004", "DEFAILLANT", null],
    ]);
    expect(lignes[0]!.commentaire).toBe("bien");
  });
  it("signale hors barème, illisible et doublon avec le numéro de ligne", () => {
    const { erreurs } = analyserImport("E1;21\nE2;abc\nE1;5", 20);
    expect(erreurs.map((e) => e.ligne)).toEqual([1, 2, 3]);
    expect(erreurs[0]!.message).toContain("hors barème");
  });
  it("accepte le collage depuis un tableur (tabulations)", () => {
    expect(analyserImport("E1\t14\nE2\t9,75", 20).lignes).toHaveLength(2);
  });
  it("refuse 21 sur 20 en saisie (SCO-CA-04)", () => {
    expect(erreurNote("NOTE", "21", 20)).toContain("entre 0 et 20");
    expect(erreurNote("NOTE", "", 20)).not.toBeNull();
    expect(erreurNote("NOTE", "12,25", 20)).toBeNull();
    expect(erreurNote("ABSENT", "", 20)).toBeNull();
    expect(lireNombre("1 2,5")).toBe(12.5);
  });
});

describe("absences", () => {
  const d = (s: string) => new Date(s);
  it("lit la durée d'un retard dans lateMinutes, celle d'une absence dans ses bornes", () => {
    const base = { startsAt: d("2026-10-01T08:00Z"), endsAt: d("2026-10-01T08:12Z") };
    expect(minutesAbsence({ ...base, kind: "RETARD", lateMinutes: 10 })).toBe(10);
    expect(minutesAbsence({ ...base, kind: "RETARD", lateMinutes: null })).toBe(12);
    expect(minutesAbsence({ startsAt: d("2026-10-01T08:00Z"), endsAt: d("2026-10-01T09:30Z"), kind: "ABSENCE", lateMinutes: null })).toBe(90);
  });
  it("le compteur d'heures égale la somme des lignes (SCO-CA-14)", () => {
    const lignes = [
      { statut: "NON_JUSTIFIEE", heures: 1.5, type: "ABSENCE", minutes: 90 },
      { statut: "NON_JUSTIFIEE", heures: 3, type: "ABSENCE", minutes: 180 },
      { statut: "JUSTIFIEE", heures: 1.5, type: "ABSENCE", minutes: 90 },
      { statut: "NON_JUSTIFIEE", heures: 0.17, type: "RETARD", minutes: 10 },
    ] as const;
    expect(compteurs([...lignes], 0)).toEqual({ nonJustifiees: 4.5, enAttente: 0, justifiees: 1.5 });
    expect(compteurs([...lignes], 10).nonJustifiees).toBe(4.67);
  });
  it("calcule la date limite et le retard de dépôt", () => {
    const fin = new Date(2026, 9, 1, 10, 0);
    expect(dateLimiteDepot(fin, 5).getDate()).toBe(6);
    expect(depotEnRetard(fin, 5, new Date(2026, 9, 6, 23, 0))).toBe(false);
    expect(depotEnRetard(fin, 5, new Date(2026, 9, 7, 0, 30))).toBe(true);
  });
  it("contrôle la pièce jointe", () => {
    expect(erreurPiece("a.pdf", 1000, "application/pdf")).toBeNull();
    expect(erreurPiece("a.exe", 1000, "application/x-msdownload")).toContain("Format refusé");
    expect(erreurPiece("gros.png", 6 * 1024 * 1024, "image/png")).toContain("5 Mo");
    expect(cleStockage("org", "dos", "Certificat é.pdf")).toBe("justificatifs/org/dos/Certificat-e.pdf");
  });
  it("borne le retard et la correction d'appel à 48 h", () => {
    expect(erreurRetard(0, 90)).not.toBeNull();
    expect(erreurRetard(100, 90)).not.toBeNull();
    expect(erreurRetard(15, 90)).toBeNull();
    const clos = new Date("2026-10-01T10:00Z");
    expect(appelModifiable(clos, new Date("2026-10-03T09:00Z"), false)).toBe(true);
    expect(appelModifiable(clos, new Date("2026-10-03T11:00Z"), false)).toBe(false);
    expect(appelModifiable(clos, new Date("2026-10-30T11:00Z"), true)).toBe(true);
  });
});

describe("examens", () => {
  const amenagement = (a: Partial<Amenagement>): Amenagement => ({ kind: "TIERS_TEMPS", extraTimeRatio: null, validFrom: null, validUntil: null, ...a });
  it("majore la durée selon le ratio de l'aménagement", () => {
    expect(dureeMajoree(90)).toBe(120);
    expect(dureeMajoree(100)).toBe(134);
    expect(dureeMajoree(90, 0.5)).toBe(135);
    expect(majorationTemps([amenagement({ extraTimeRatio: 0.33 })])).toBe(0.33);
    expect(majorationTemps([amenagement({ kind: "SALLE_ISOLEE" })])).toBeNull();
  });
  it("ne retient que les aménagements en vigueur à la date de l'épreuve", () => {
    const l = [amenagement({ validFrom: new Date("2026-09-01"), validUntil: new Date("2027-06-30") })];
    expect(aTiersTemps(l, new Date("2026-12-10T08:00Z"))).toBe(true);
    expect(aTiersTemps(l, new Date("2027-07-02T08:00Z"))).toBe(false);
    expect(amenagementsValides([amenagement({ kind: "SALLE_ISOLEE" })], new Date("2026-12-10T08:00Z"))).toHaveLength(1);
  });
  it("interprète une date locale à l'heure de Paris, été comme hiver", () => {
    expect(dateParis("2027-01-20T09:45")?.toISOString()).toBe("2027-01-20T08:45:00.000Z");
    expect(dateParis("2027-07-01T09:45:00")?.toISOString()).toBe("2027-07-01T07:45:00.000Z");
    expect(dateParis("n'importe quoi")).toBeNull();
  });
  it("détecte deux épreuves le même jour pour un même public", () => {
    const base = { programmeId: "p", date: "2026-11-17" };
    expect(detecterConflits([{ ...base, id: "1", titre: "A", groupeIds: [] }, { ...base, id: "2", titre: "B", groupeIds: ["g1"] }])).toHaveLength(1);
    expect(detecterConflits([{ ...base, id: "1", titre: "A", groupeIds: ["g1"] }, { ...base, id: "2", titre: "B", groupeIds: ["g2"] }])).toHaveLength(0);
  });
  it("refuse automatiquement un rattrapage sans absence justifiée", () => {
    expect(rattrapageRecevable({ statutNote: "ABSENT", absenceJustifiee: false }).refusAutomatique).toBe(true);
    expect(rattrapageRecevable({ statutNote: "ABSENT", absenceJustifiee: true }).recevable).toBe(true);
    expect(rattrapageRecevable({ statutNote: "NOTE", absenceJustifiee: false }).recevable).toBe(false);
    expect(rattrapageRecevable({ statutNote: "ABSENT_JUSTIFIE", absenceJustifiee: false }).recevable).toBe(true);
  });
});

describe("règles", () => {
  it("retombe sur les défauts pour des valeurs invalides", () => {
    const r = normaliserRegles({ seuilUE: 99, compensation: { active: false }, codesJury: [{ code: "x y", label: "?", outcome: "VALIDE" }] });
    expect(r.seuilUE).toBe(REGLES_DEFAUT.seuilUE);
    expect(r.compensation.active).toBe(false);
    expect(r.codesJury).toEqual(REGLES_DEFAUT.codesJury);
    expect(normaliserRegles(null)).toEqual(REGLES_DEFAUT);
  });
  it("conserve la version de l'établissement et l'aller-retour des motifs avec catégorie", () => {
    expect(normaliserRegles({}, 4).version).toBe(4);
    const { motifs, erreurs } = texteVersMotifs(motifsVersTexte(REGLES_DEFAUT.motifsJustificatif));
    expect(erreurs).toEqual([]);
    expect(motifs).toEqual(REGLES_DEFAUT.motifsJustificatif);
    expect(texteVersMotifs("x | Test | INCONNUE | pièce").erreurs[0]).toContain("catégorie inconnue");
  });
  it("aller-retour des codes de jury", () => {
    const t = codesJuryVersTexte(REGLES_DEFAUT.codesJury);
    const { codes, erreurs } = texteVersCodesJury(t);
    expect(erreurs).toEqual([]);
    expect(codes).toEqual(REGLES_DEFAUT.codesJury);
    expect(texteVersCodesJury("ZZ | Test | INCONNU | -").erreurs[0]).toContain("décision inconnue");
    expect(texteVersCodesJury("A | x | VALIDE | -\nA | y | VALIDE | -").erreurs[0]).toContain("double");
  });
});

describe("permissions", () => {
  it("réserve les pièces au secrétariat", () => {
    expect(p.peutVoirPiece("SECRETARIAT")).toBe(true);
    expect(p.peutVoirPiece("GESTIONNAIRE")).toBe(false);
    expect(p.peutVoirPiece("ADMIN")).toBe(false);
    expect(p.peutInstruireJustificatif("SECRETARIAT")).toBe(true);
    expect(p.peutInstruireJustificatif("GESTIONNAIRE")).toBe(false);
    expect(p.peutVoirPiece("ENSEIGNANT")).toBe(false);
    expect(p.peutVoirPiece("CHEF_DEPARTEMENT")).toBe(false);
    expect(p.peutVoirPiece("ETUDIANT")).toBe(false);
  });
  it("seul le président corrige un jury verrouillé (SCO-CA-09)", () => {
    expect(p.estPresidentJury("CHEF_DEPARTEMENT")).toBe(true);
    expect(p.estPresidentJury("SECRETARIAT")).toBe(false);
    expect(p.estPresidentJury("ENSEIGNANT")).toBe(false);
  });
  it("l'étudiant ne saisit ni notes ni décisions", () => {
    expect(p.peutSaisirNotes("CHEF_DEPARTEMENT")).toBe(false);
    expect(p.peutSaisirNotes("DIRECTION")).toBe(false);
    expect(p.peutConsulterNotes("CHEF_DEPARTEMENT")).toBe(true);
    expect(p.peutConsulterNotes("DIRECTION")).toBe(true);
    expect(p.peutFaireAppel("CHEF_DEPARTEMENT")).toBe(false);
    expect(p.peutVoirEffectifs("CHEF_DEPARTEMENT")).toBe(true);
    expect(p.peutVoirEffectifs("ENSEIGNANT")).toBe(false);
    expect(p.peutSaisirNotes("ETUDIANT")).toBe(false);
    expect(p.peutSaisirDecisionJury("ETUDIANT")).toBe(false);
    expect(p.peutPublierNotes("ENSEIGNANT")).toBe(false);
  });
});
