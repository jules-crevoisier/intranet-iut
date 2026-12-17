import { describe, expect, it } from "vitest";
import {
  aConflitBloquant,
  evaluerSerie,
  sallesLibres,
  seChevauchent,
  trouverConflits,
  type Occupation,
} from "./conflits";
import { analyserReglesSalles, modeValidation, normaliserRegles, peutValiderSalle, REGLES_PAR_DEFAUT, validerDemande } from "./regles";
import { ajouterJours, lundiDe, parisVersUtc, serieHebdomadaire } from "./temps";

const h = (date: string, heure: string) => parisVersUtc(date, heure)!;

const cours: Occupation = {
  id: "s1",
  salleId: "B101",
  debut: h("2026-10-15", "08:00"),
  fin: h("2026-10-15", "10:00"),
  origine: "cours",
  libelle: "R1.01 Intégration web",
};

describe("chevauchement", () => {
  it("détecte un recouvrement partiel", () => {
    expect(seChevauchent({ debut: h("2026-10-15", "09:00"), fin: h("2026-10-15", "11:00") }, cours)).toBe(true);
  });
  it("ne signale pas deux créneaux qui se touchent", () => {
    expect(seChevauchent({ debut: h("2026-10-15", "10:00"), fin: h("2026-10-15", "11:00") }, cours)).toBe(false);
    expect(seChevauchent({ debut: h("2026-10-15", "07:00"), fin: h("2026-10-15", "08:00") }, cours)).toBe(false);
  });
});

describe("SAL-CA-01 : conflit avec un cours", () => {
  it("refuse une demande à 9 h dans une salle occupée de 8 h à 10 h et nomme le cours", () => {
    const c = trouverConflits({ salleId: "B101", debut: h("2026-10-15", "09:00"), fin: h("2026-10-15", "10:30") }, [cours]);
    expect(c).toHaveLength(1);
    expect(c[0]!.bloquant).toBe(true);
    expect(c[0]!.occupation.libelle).toContain("Intégration web");
  });
  it("ignore les occupations d'une autre salle", () => {
    expect(aConflitBloquant({ salleId: "B102", debut: h("2026-10-15", "09:00"), fin: h("2026-10-15", "10:00") }, [cours])).toBe(false);
  });
});

describe("demandes en attente", () => {
  const attente: Occupation = { ...cours, id: "r1", origine: "reservation-attente", libelle: "Conférence" };
  it("est signalée mais non bloquante", () => {
    const creneau = { salleId: "B101", debut: h("2026-10-15", "08:30"), fin: h("2026-10-15", "09:30") };
    expect(trouverConflits(creneau, [attente])[0]!.bloquant).toBe(false);
    expect(aConflitBloquant(creneau, [attente])).toBe(false);
  });
  it("une réservation validée ou un blocage bloquent", () => {
    const creneau = { salleId: "B101", debut: h("2026-10-15", "08:30"), fin: h("2026-10-15", "09:30") };
    expect(aConflitBloquant(creneau, [{ ...cours, origine: "reservation-validee" }])).toBe(true);
    expect(aConflitBloquant(creneau, [{ ...cours, origine: "blocage" }])).toBe(true);
  });
});

describe("salles libres", () => {
  const salles = [
    { id: "B101", capacite: 32 },
    { id: "B102", capacite: 32 },
    { id: "A1", capacite: 160 },
    { id: "S1", capacite: 20 },
  ];
  it("exclut les salles occupées et trop petites, et trie par capacité la plus proche", () => {
    const res = sallesLibres(salles, [cours], h("2026-10-15", "09:00"), h("2026-10-15", "10:00"), 25);
    expect(res.map((s) => s.id)).toEqual(["B102", "A1"]);
  });
});

describe("SAL-CA-08 : série avec une occurrence en conflit", () => {
  it("accepte 9 occurrences sur 10 et refuse celle en conflit", () => {
    const dates = serieHebdomadaire("2026-10-01", "2026-12-03");
    expect(dates).toHaveLength(10);
    const creneaux = dates.map((d) => ({ salleId: "B101", debut: h(d, "14:00"), fin: h(d, "16:00") }));
    const occupation: Occupation = { ...cours, debut: h("2026-10-22", "15:00"), fin: h("2026-10-22", "17:00") };
    const res = evaluerSerie(creneaux, [occupation]);
    expect(res.acceptees).toHaveLength(9);
    expect(res.refusees).toHaveLength(1);
    expect(res.refusees[0]!.creneau.debut).toEqual(h("2026-10-22", "14:00"));
  });
  it("plafonne la série à 20 occurrences", () => {
    expect(serieHebdomadaire("2026-09-01", "2027-12-31")).toHaveLength(20);
  });
});

describe("temps de Paris", () => {
  it("convertit en tenant compte de l'heure d'été", () => {
    expect(h("2026-07-01", "10:00").toISOString()).toBe("2026-07-01T08:00:00.000Z");
    expect(h("2026-12-01", "10:00").toISOString()).toBe("2026-12-01T09:00:00.000Z");
  });
  it("gère le passage à l'heure d'hiver", () => {
    expect(h("2026-10-25", "09:00").toISOString()).toBe("2026-10-25T08:00:00.000Z");
  });
  it("refuse une date inexistante", () => {
    expect(parisVersUtc("2026-02-30", "10:00")).toBeNull();
    expect(parisVersUtc("2026-10-15", "25:00")).toBeNull();
  });
  it("calcule le lundi de la semaine", () => {
    expect(lundiDe("2026-10-15")).toBe("2026-10-12");
    expect(lundiDe("2026-10-18")).toBe("2026-10-12");
    expect(ajouterJours("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("validation d'une demande", () => {
  const maintenant = h("2026-10-01", "09:00");
  const base = { date: "2026-10-15", debut: "14:00", fin: "16:00", objet: "Réunion de projet", effectif: 20 };
  it("accepte une demande correcte", () => {
    const r = validerDemande(base, { capacite: 30 }, maintenant);
    expect(r.erreurs).toEqual([]);
    expect(r.demande?.debut).toEqual(h("2026-10-15", "14:00"));
  });
  it("SAL-CA-05 : refuse 40 personnes dans une salle de 30 en citant la capacité", () => {
    const r = validerDemande({ ...base, effectif: 40 }, { capacite: 30 }, maintenant);
    expect(r.erreurs.join(" ")).toContain("30 places");
  });
  it("refuse un objet trop court, un horaire hors ouverture et le dimanche", () => {
    expect(validerDemande({ ...base, objet: "ok" }, { capacite: 30 }, maintenant).erreurs).toHaveLength(1);
    expect(validerDemande({ ...base, debut: "06:00" }, { capacite: 30 }, maintenant).erreurs.join(" ")).toContain("horaires d’ouverture");
    expect(validerDemande({ ...base, date: "2026-10-18" }, { capacite: 30 }, maintenant).erreurs.join(" ")).toContain("dimanche");
  });
  it("refuse un créneau passé et une fin avant le début", () => {
    expect(validerDemande({ ...base, date: "2026-09-01" }, { capacite: 30 }, maintenant).erreurs.join(" ")).toContain("passé");
    expect(validerDemande({ ...base, fin: "13:00" }, { capacite: 30 }, maintenant).erreurs.join(" ")).toContain("postérieure");
  });
});

describe("blocages de salle", () => {
  const blocage: Occupation = { id: "b1", salleId: "B101", debut: h("2026-10-15", "08:00"), fin: h("2026-10-16", "18:00"), origine: "blocage", libelle: "Travaux : éclairage" };
  it("un blocage empêche la réservation et la recherche de salles libres", () => {
    expect(aConflitBloquant({ salleId: "B101", debut: h("2026-10-15", "14:00"), fin: h("2026-10-15", "16:00") }, [blocage])).toBe(true);
    const salles = [{ id: "B101", capacite: 30 }, { id: "B102", capacite: 30 }];
    expect(sallesLibres(salles, [blocage], h("2026-10-15", "14:00"), h("2026-10-15", "16:00")).map((s) => s.id)).toEqual(["B102"]);
  });
});

describe("règles de partage (SAL-CA-10)", () => {
  const liens = [
    { departmentId: "mmi", bookingMode: "AUTOMATIQUE", priority: 10 },
    { departmentId: "info", bookingMode: "MANUELLE", priority: 5 },
    { departmentId: "gea", bookingMode: "INTERDITE", priority: 0 },
  ];
  const p = { role: "enseignant", typeSalle: "SALLE_TD", liens, departementsDemandeur: ["info"] };
  it("suit le mode de réservation du département du demandeur", () => {
    expect(modeValidation(p)).toMatchObject({ mode: "manuelle", priorite: 5 });
    expect(modeValidation({ ...p, departementsDemandeur: ["mmi"] })).toMatchObject({ mode: "automatique", priorite: 10 });
    expect(modeValidation({ ...p, departementsDemandeur: ["gea"] }).mode).toBe("interdite");
  });
  it("prend la règle la plus favorable quand le demandeur a plusieurs départements", () => {
    expect(modeValidation({ ...p, departementsDemandeur: ["gea", "info"] }).mode).toBe("manuelle");
  });
  it("manuelle pour un département sans règle sur la salle, automatique sans règle du tout", () => {
    expect(modeValidation({ ...p, departementsDemandeur: ["rt"] }).mode).toBe("manuelle");
    expect(modeValidation({ ...p, liens: [] }).mode).toBe("automatique");
  });
  it("amphithéâtre : validation manuelle selon le paramètre", () => {
    expect(modeValidation({ ...p, departementsDemandeur: ["mmi"], typeSalle: "AMPHI", amphiValidationManuelle: true }).mode).toBe("manuelle");
    expect(modeValidation({ ...p, departementsDemandeur: ["mmi"], typeSalle: "AMPHI", amphiValidationManuelle: false }).mode).toBe("automatique");
  });
  it("gestionnaire, direction et administrateur valident toujours ; le chef de département valide sa salle", () => {
    expect(modeValidation({ ...p, role: "gestionnaire", departementsDemandeur: ["gea"] }).mode).toBe("automatique");
    expect(modeValidation({ ...p, role: "chef-departement", departementsDemandeur: ["info"] }).mode).toBe("automatique");
    expect(modeValidation({ ...p, role: "chef-departement", departementsDemandeur: ["gea"] }).mode).toBe("interdite");
  });
  it("droits de validation par salle", () => {
    expect(peutValiderSalle("gestionnaire", "x", [])).toBe(true);
    expect(peutValiderSalle("responsable-edt", "mmi", ["mmi", "info"])).toBe(true);
    expect(peutValiderSalle("chef-departement", "gea", ["mmi"])).toBe(false);
    expect(peutValiderSalle("enseignant", "mmi", ["mmi"])).toBe(false);
  });
});

describe("règles paramétrables", () => {
  it("complète les paramètres absents par les valeurs par défaut", () => {
    expect(normaliserRegles(undefined)).toEqual(REGLES_PAR_DEFAUT);
    expect(normaliserRegles({ dureeMaxMinutes: 120, objetMin: "x" }).dureeMaxMinutes).toBe(120);
    expect(normaliserRegles({ dureeMaxMinutes: 120, objetMin: "x" }).objetMin).toBe(REGLES_PAR_DEFAUT.objetMin);
  });
  it("applique la durée maximale et le préavis du paramètre", () => {
    const maintenant = h("2026-10-01", "09:00");
    const base = { date: "2026-10-01", debut: "09:30", fin: "11:30", objet: "Réunion de projet", effectif: 10 };
    const r = { ...REGLES_PAR_DEFAUT, dureeMaxMinutes: 60, preavisMinutes: 120 };
    const erreurs = validerDemande(base, { capacite: 30 }, maintenant, r).erreurs.join(" ");
    expect(erreurs).toContain("1 h");
    expect(erreurs).toContain("préavis");
  });
  it("analyse la saisie d'administration", () => {
    const ok = analyserReglesSalles({ ouvertureMinutes: "08:00", fermetureMinutes: "19:00", dureeMaxMinutes: "240", preavisMinutes: "60", occurrencesMax: "10", objetMin: "5", objetMax: "200", amphiValidationManuelle: "on" });
    expect(ok.valeur).toMatchObject({ ouvertureMinutes: 480, fermetureMinutes: 1140, amphiValidationManuelle: true });
    expect(analyserReglesSalles({ ouvertureMinutes: "20:00", fermetureMinutes: "08:00", dureeMaxMinutes: "240", preavisMinutes: "0", occurrencesMax: "10", objetMin: "5", objetMax: "200" }).erreurs.join(" ")).toContain("fermeture");
  });
});
