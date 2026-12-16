import { describe, expect, it } from "vitest";
import { buildIcs, icsEscape, icsFold } from "./ics";
import { decodeProject, describeProject, encodeProject, validateProject } from "./project";
import { CANCEL_NOTE, isCancelled, isOperable, itemName, loanState } from "./states";

describe("projet", () => {
  it("encode et décode le type de projet", () => {
    const raw = encodeProject("SAE", " Tournage du court-métrage ");
    expect(raw).toBe("SAE|Tournage du court-métrage");
    expect(decodeProject(raw)).toEqual({ kind: "SAE", motif: "Tournage du court-métrage" });
    expect(describeProject(raw)).toBe("SAÉ : Tournage du court-métrage");
  });
  it("lit un ancien motif libre", () => {
    expect(decodeProject("Portrait en studio")).toEqual({ kind: null, motif: "Portrait en studio" });
    expect(describeProject("Portrait en studio")).toBe("Portrait en studio");
  });
  it("exige un motif pour une association", () => {
    expect(validateProject("ASSO", "")).not.toBeNull();
    expect(validateProject("ASSO", "Soirée du bureau des étudiants")).toBeNull();
    expect(validateProject("PERSO", "")).toBeNull();
    expect(validateProject("AUTRE", "")).not.toBeNull();
    expect(validateProject("PERSO", "x".repeat(501))).not.toBeNull();
  });
});

describe("états", () => {
  it("distingue annulé et refusé", () => {
    expect(isCancelled("REFUSE", `${CANCEL_NOTE}.`)).toBe(true);
    expect(isCancelled("REFUSE", "Matériel indisponible")).toBe(false);
    expect(loanState("REFUSE", { cancelled: true }).label).toBe("Annulé");
    expect(loanState("REFUSE").label).toBe("Refusé");
    expect(loanState("RENDU", { withReserves: true }).label).toBe("Rendu avec réserves");
  });
  it("un exemplaire en panne n'est pas prêtable", () => {
    expect(isOperable({ status: "DISPONIBLE", condition: "BON" })).toBe(true);
    expect(isOperable({ status: "MAINTENANCE", condition: "BON" })).toBe(false);
    expect(isOperable({ status: "DISPONIBLE", condition: "HORS_SERVICE" })).toBe(false);
  });
  it("nomme un exemplaire avec sa référence", () => {
    expect(itemName({ label: "Objectif 24-70 mm f/2,8", inventoryNumber: "INV-0012" })).toBe("Objectif 24-70 mm f/2,8 (réf. INV-0012)");
  });
});

describe("export ICS", () => {
  it("échappe et replie les lignes", () => {
    expect(icsEscape("a,b;c\nd")).toBe("a\\,b\;c\\nd");
    const folded = icsFold("X".repeat(200));
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("produit un événement en dates absolues UTC avec lieu et lien", () => {
    const ics = buildIcs([
      {
        uid: "loan-1@nexus",
        stamp: new Date("2027-01-12T10:00:00Z"),
        start: new Date("2027-01-14T08:00:00Z"),
        end: new Date("2027-01-14T16:00:00Z"),
        summary: "Retrait : caméra",
        location: "Salle matériel, bâtiment A",
        url: "https://exemple.invalid/materiel/emprunts/1",
      },
    ]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART:20270114T080000Z");
    expect(ics).toContain("DTEND:20270114T160000Z");
    expect(ics).toContain("LOCATION:Salle matériel\\, bâtiment A");
    expect(ics).toContain("URL:https://exemple.invalid/materiel/emprunts/1");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
