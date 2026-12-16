import { describe, expect, it } from "vitest";
import {
  applyTransition, availableActions, businessDaysBetween, isReduction, latenessDays, parseWorkflow, validateConstraintDraft, statusLabel,
  type TransitionContext,
} from "./constraint-workflow";

const ctx = (o: Partial<TransitionContext> = {}): TransitionContext => ({
  status: "SOUMISE", workflow: { stage: "RESPONSABLE", contestations: 0 }, overThreshold: false, twoLevels: true,
  actorRole: "RESPONSABLE_EDT", actorId: "edt", teacherId: "ens", ...o,
});
const wed = { weekdays: [3], startMinute: null, endMinute: null };
const wedMorning = { weekdays: [3], startMinute: 480, endMinute: 780 };

describe("circuit d'instruction : actions possibles", () => {
  it("l'enseignant soumet un brouillon, retire une soumise, conteste un refus", () => {
    expect(availableActions(ctx({ status: "BROUILLON", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["SUBMIT"]);
    expect(availableActions(ctx({ actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["WITHDRAW"]);
    expect(availableActions(ctx({ status: "REFUSEE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["CONTEST"]);
  });
  it("le responsable EDT décide sous le seuil et peut transmettre", () => {
    const a = availableActions(ctx());
    expect(a).toEqual(expect.arrayContaining(["ACCEPT_DURE", "ACCEPT_PREFERENCE", "ACCEPT_PARTIAL", "REFUSE", "TRANSMIT"]));
  });
  it("au-dessus du seuil, accepter et refuser sont remplacés par transmettre (CON-CA-03)", () => {
    expect(availableActions(ctx({ overThreshold: true }))).toEqual(["TRANSMIT"]);
  });
  it("en circuit à un niveau, le seuil ne s'applique pas et la transmission n'existe pas", () => {
    const a = availableActions(ctx({ overThreshold: true, twoLevels: false }));
    expect(a).not.toContain("TRANSMIT");
    expect(a).toContain("REFUSE");
  });
  it("le chef décide, y compris ce qui lui a été transmis, mais pas le responsable EDT une fois transmis", () => {
    const transmise = { stage: "CHEF" as const, contestations: 0, transmittedAt: "2026-06-20T00:00:00Z" };
    expect(availableActions(ctx({ workflow: transmise, actorRole: "CHEF_DEPARTEMENT", actorId: "chef" }))).toContain("REFUSE");
    expect(availableActions(ctx({ workflow: transmise }))).toEqual([]);
  });
  it("un enseignant ne décide pas et un responsable EDT ne décide pas sa propre demande", () => {
    expect(availableActions(ctx({ actorRole: "ENSEIGNANT", actorId: "autre" }))).toEqual([]);
    expect(availableActions(ctx({ actorId: "ens" }))).toEqual(expect.not.arrayContaining(["REFUSE"]));
  });
  it("aucune action sur une demande expirée", () => {
    expect(availableActions(ctx({ status: "EXPIREE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual([]);
  });
});

describe("circuit d'instruction : transitions", () => {
  it("refuse sans motif et signale le champ (CON-CA-02)", () => {
    const r = applyTransition(ctx(), "REFUSE", { reason: "" });
    expect(r).toMatchObject({ ok: false, field: "reason" });
  });
  it("accepte comme dure sans motif et écrit une décision", () => {
    const r = applyTransition(ctx(), "ACCEPT_DURE");
    expect(r).toMatchObject({ ok: true, status: "ACCEPTEE_DURE", hardness: "DURE" });
  });
  it("exige un poids de 1 à 10 pour une préférence", () => {
    expect(applyTransition(ctx(), "ACCEPT_PREFERENCE", { reason: "Trop de séances le soir sinon." })).toMatchObject({ ok: false, field: "weight" });
    expect(applyTransition(ctx(), "ACCEPT_PREFERENCE", { reason: "Trop de séances le soir sinon.", weight: 6 })).toMatchObject({ ok: true, status: "ACCEPTEE_PREFERENCE", weight: 6 });
  });
  it("accepte en partie « mercredi matin seulement » et garde la demande initiale (CON-CA-04)", () => {
    const r = applyTransition(ctx(), "ACCEPT_PARTIAL", { reason: "Mercredi matin seulement, l’après-midi est nécessaire.", initial: wed, retained: wedMorning });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.workflow.partial).toEqual({ initial: wed, retained: wedMorning });
      expect(statusLabel(r.status, r.workflow)).toBe("Acceptée en partie, comme contrainte dure");
    }
  });
  it("refuse une plage retenue plus large que la demande", () => {
    expect(isReduction(wedMorning, wed)).toBe(false);
    expect(isReduction(wed, wed)).toBe(false);
    expect(isReduction(wed, wedMorning)).toBe(true);
    const r = applyTransition(ctx(), "ACCEPT_PARTIAL", { reason: "Motif suffisamment long.", initial: wedMorning, retained: wed });
    expect(r).toMatchObject({ ok: false, field: "retained" });
  });
  it("la transmission garde l'avis du responsable et passe l'étape au chef", () => {
    const r = applyTransition(ctx({ overThreshold: true }), "TRANSMIT", { reason: "Un jour entier sans cours dépasse le seuil du département." });
    expect(r.ok && r.workflow.stage).toBe("CHEF");
    expect(r.ok && r.workflow.avis).toContain("seuil");
    expect(r.ok && r.decision).toBeUndefined();
  });
  it("une contestation relance un cycle, et la deuxième part chez le chef", () => {
    const first = applyTransition(ctx({ status: "REFUSEE", actorRole: "ENSEIGNANT", actorId: "ens" }), "CONTEST", { reason: "Voici un justificatif complémentaire." });
    expect(first.ok && first.workflow).toMatchObject({ stage: "RESPONSABLE", contestations: 1 });
    const second = applyTransition(ctx({ status: "REFUSEE", workflow: { stage: "RESPONSABLE", contestations: 1 }, actorRole: "ENSEIGNANT", actorId: "ens" }), "CONTEST", { reason: "Deuxième demande de réexamen." });
    expect(second.ok && second.workflow).toMatchObject({ stage: "CHEF", contestations: 2 });
  });
  it("interdit une action hors circuit", () => {
    expect(applyTransition(ctx({ overThreshold: true }), "REFUSE", { reason: "Motif suffisamment long." }).ok).toBe(false);
    expect(applyTransition(ctx({ status: "BROUILLON", actorRole: "ENSEIGNANT", actorId: "ens" }), "REFUSE", { reason: "Motif suffisamment long." }).ok).toBe(false);
  });
  it("relit le circuit stocké dans l'impact estimé, avec valeurs par défaut", () => {
    expect(parseWorkflow({ slotsLost: 3, sessionsAffected: 2, score: 0.04 })).toEqual({ stage: "RESPONSABLE", contestations: 0, transmittedAt: undefined, transmittedById: undefined, avis: undefined, partial: undefined, afterLock: undefined });
    expect(parseWorkflow(null).stage).toBe("RESPONSABLE");
  });
});

describe("délais et saisie", () => {
  it("compte les jours ouvrés et le retard (CON-CA-11)", () => {
    // du vendredi 5 juin au mercredi 10 juin 2026 : lundi, mardi, mercredi = 3 jours ouvrés
    expect(businessDaysBetween(new Date("2026-06-05T10:00:00Z"), new Date("2026-06-10T10:00:00Z"))).toBe(3);
    expect(latenessDays(new Date("2026-06-01T10:00:00Z"), new Date("2026-06-10T10:00:00Z"), 5)).toBe(2);
    expect(latenessDays(new Date("2026-06-08T10:00:00Z"), new Date("2026-06-10T10:00:00Z"), 5)).toBe(0);
  });
  it("valide une saisie : motif obligatoire, fin après début, jours requis", () => {
    const ok = { kind: "INDISPONIBILITE", recurrence: "HEBDOMADAIRE", weekdays: [3], startMinute: 840, endMinute: 1035, value: null, startsOn: null, endsOn: null, reason: "Enseignement dans un autre établissement." };
    expect(validateConstraintDraft(ok)).toEqual({});
    expect(validateConstraintDraft({ ...ok, reason: "" }).reason).toBeDefined();
    expect(validateConstraintDraft({ ...ok, endMinute: 800 }).endMinute).toBeDefined();
    expect(validateConstraintDraft({ ...ok, weekdays: [] }).weekdays).toBeDefined();
    expect(validateConstraintDraft({ ...ok, kind: "MAX_HEURES_JOUR", weekdays: [], startMinute: null, endMinute: null }).value).toBeDefined();
    expect(validateConstraintDraft({ ...ok, recurrence: "PONCTUELLE", startsOn: "2026-10-10", endsOn: "2026-10-01" }).endsOn).toBeDefined();
  });
});
