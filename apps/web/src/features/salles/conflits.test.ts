import { describe, expect, it } from "vitest";
import {
  aConflitBloquant,
  evaluerSerie,
  sallesLibres,
  seChevauchent,
  trouverConflits,
  type Occupation,
} from "./conflits";
import { modeValidation, validerDemande } from "./regles";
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

describe("mode de validation (SAL-CA-10)", () => {
  const p = { role: "enseignant", typeSalle: "SALLE_TD", departementProprietaire: "mmi", departementsDemandeur: ["info"] };
  it("manuelle pour un département non propriétaire", () => {
    expect(modeValidation(p)).toBe("manuelle");
  });
  it("automatique pour le département propriétaire, sauf amphithéâtre", () => {
    expect(modeValidation({ ...p, departementsDemandeur: ["mmi"] })).toBe("automatique");
    expect(modeValidation({ ...p, departementsDemandeur: ["mmi"], typeSalle: "AMPHI" })).toBe("manuelle");
  });
  it("automatique pour le gestionnaire", () => {
    expect(modeValidation({ ...p, role: "gestionnaire" })).toBe("automatique");
  });
});
