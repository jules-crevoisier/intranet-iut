import { describe, expect, it } from "vitest";
import {
  addBusinessDays, applyTransition, availableActions, businessDaysBetween, deadlineOf, isReduction, latenessDays, statusLabel, validateConstraintDraft,
  type TransitionContext,
} from "./constraint-workflow";

const ctx = (o: Partial<TransitionContext> = {}): TransitionContext => ({
  status: "SOUMISE", contestationCount: 0, transmitted: false, overThreshold: false, twoLevels: true, overdue: false,
  actorRole: "RESPONSABLE_EDT", actorId: "edt", teacherId: "ens", ...o,
});
const wed = { weekdays: [3], startMinute: null, endMinute: null };
const wedMorning = { weekdays: [3], startMinute: 480, endMinute: 780 };

describe("circuit d'instruction : actions possibles", () => {
  it("l'enseignant soumet un brouillon, retire une soumise, conteste un refus ou une décision partielle", () => {
    expect(availableActions(ctx({ status: "BROUILLON", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["SUBMIT"]);
    expect(availableActions(ctx({ actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["WITHDRAW"]);
    expect(availableActions(ctx({ status: "REFUSEE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["CONTEST"]);
    expect(availableActions(ctx({ status: "PARTIELLE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual(["CONTEST"]);
  });
  it("une demande transmise ne se retire plus", () => {
    expect(availableActions(ctx({ status: "TRANSMISE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual([]);
  });
  it("le nombre de contestations est plafonné", () => {
    expect(availableActions(ctx({ status: "REFUSEE", contestationCount: 3, actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual([]);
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
  it("le chef décide ce qui lui est transmis, pas le responsable EDT", () => {
    expect(availableActions(ctx({ status: "TRANSMISE", transmitted: true, actorRole: "CHEF_DEPARTEMENT", actorId: "chef" }))).toContain("REFUSE");
    expect(availableActions(ctx({ status: "TRANSMISE", transmitted: true }))).toEqual([]);
  });
  it("l'administrateur et la direction ne décident pas", () => {
    expect(availableActions(ctx({ actorRole: "ADMIN", actorId: "adm" }))).toEqual([]);
    expect(availableActions(ctx({ actorRole: "DIRECTION", actorId: "dir" }))).toEqual([]);
  });
  it("un enseignant ne décide pas et un responsable EDT ne décide pas sa propre demande", () => {
    expect(availableActions(ctx({ actorRole: "ENSEIGNANT", actorId: "autre" }))).toEqual([]);
    expect(availableActions(ctx({ actorId: "ens" }))).toEqual(expect.not.arrayContaining(["REFUSE"]));
  });
  it("aucune action sur une demande expirée", () => {
    expect(availableActions(ctx({ status: "EXPIREE", actorRole: "ENSEIGNANT", actorId: "ens" }))).toEqual([]);
  });
  it("la clôture comme expirée n'est offerte qu'après l'échéance", () => {
    expect(availableActions(ctx())).not.toContain("EXPIRE");
    expect(availableActions(ctx({ overdue: true }))).toContain("EXPIRE");
  });
});

describe("circuit d'instruction : transitions", () => {
  it("refuse sans motif et signale le champ (CON-CA-02)", () => {
    const r = applyTransition(ctx(), "REFUSE", { reason: "" });
    expect(r).toMatchObject({ ok: false, field: "reason" });
  });
  it("accepte comme dure sans motif et écrit une décision", () => {
    const r = applyTransition(ctx(), "ACCEPT_DURE");
    expect(r).toMatchObject({ ok: true, status: "ACCEPTEE_DURE", hardness: "DURE", decision: { outcome: "ACCEPTEE_DURE" } });
  });
  it("exige un poids de 1 à 10 pour une préférence", () => {
    expect(applyTransition(ctx(), "ACCEPT_PREFERENCE", { reason: "Trop de séances le soir sinon." })).toMatchObject({ ok: false, field: "weight" });
    expect(applyTransition(ctx(), "ACCEPT_PREFERENCE", { reason: "Trop de séances le soir sinon.", weight: 6 })).toMatchObject({ ok: true, status: "ACCEPTEE_PREFERENCE", weight: 6 });
  });
  it("accepte en partie « mercredi matin seulement » : état PARTIELLE, plage retenue séparée de la demande (CON-CA-04)", () => {
    const r = applyTransition(ctx(), "ACCEPT_PARTIAL", { reason: "Mercredi matin seulement, l’après-midi est nécessaire.", initial: wed, retained: wedMorning });
    expect(r).toMatchObject({ ok: true, status: "PARTIELLE", hardness: "DURE", retained: wedMorning, decision: { outcome: "PARTIELLE" } });
    if (r.ok) expect(statusLabel(r.status, { hardness: r.hardness })).toBe("Acceptée en partie, comme contrainte dure");
  });
  it("une acceptation en partie en préférence réclame un poids", () => {
    const base = { reason: "Mercredi matin seulement, motif suffisant.", initial: wed, retained: wedMorning, partialHardness: "PREFERENCE" as const };
    expect(applyTransition(ctx(), "ACCEPT_PARTIAL", base)).toMatchObject({ ok: false, field: "weight" });
    expect(applyTransition(ctx(), "ACCEPT_PARTIAL", { ...base, weight: 4 })).toMatchObject({ ok: true, status: "PARTIELLE", hardness: "PREFERENCE", weight: 4 });
  });
  it("refuse une plage retenue plus large que la demande", () => {
    expect(isReduction(wedMorning, wed)).toBe(false);
    expect(isReduction(wed, wed)).toBe(false);
    expect(isReduction(wed, wedMorning)).toBe(true);
    const r = applyTransition(ctx(), "ACCEPT_PARTIAL", { reason: "Motif suffisamment long.", initial: wedMorning, retained: wed });
    expect(r).toMatchObject({ ok: false, field: "retained" });
  });
  it("la transmission passe en TRANSMISE, garde l'avis du responsable et journalise une décision de transmission", () => {
    const r = applyTransition(ctx({ overThreshold: true }), "TRANSMIT", { reason: "Un jour entier sans cours dépasse le seuil du département." });
    expect(r).toMatchObject({ ok: true, status: "TRANSMISE", decision: { outcome: "TRANSMISE" } });
    expect(r.ok && r.transmit?.note).toContain("seuil");
  });
  it("une contestation relance le circuit : chez le responsable, ou chez le chef si la demande avait été transmise", () => {
    const first = applyTransition(ctx({ status: "REFUSEE", actorRole: "ENSEIGNANT", actorId: "ens" }), "CONTEST", { reason: "Voici un justificatif complémentaire." });
    expect(first).toMatchObject({ ok: true, status: "SOUMISE", contest: true, retained: null });
    const second = applyTransition(ctx({ status: "REFUSEE", transmitted: true, contestationCount: 1, actorRole: "ENSEIGNANT", actorId: "ens" }), "CONTEST", { reason: "Deuxième demande de réexamen." });
    expect(second).toMatchObject({ ok: true, status: "TRANSMISE", contest: true });
  });
  it("interdit une action hors circuit", () => {
    expect(applyTransition(ctx({ overThreshold: true }), "REFUSE", { reason: "Motif suffisamment long." }).ok).toBe(false);
    expect(applyTransition(ctx({ status: "BROUILLON", actorRole: "ENSEIGNANT", actorId: "ens" }), "REFUSE", { reason: "Motif suffisamment long." }).ok).toBe(false);
  });
  it("libelle les états complets, y compris contestés", () => {
    expect(statusLabel("SOUMISE", { contestationCount: 1 })).toBe("Contestée, en attente d’instruction");
    expect(statusLabel("TRANSMISE")).toBe("Transmise au chef de département");
    expect(statusLabel("PARTIELLE", { hardness: "PREFERENCE" })).toBe("Acceptée en partie, comme préférence pondérée");
  });
});

describe("délais et saisie", () => {
  it("compte les jours ouvrés et le retard (CON-CA-11)", () => {
    // du vendredi 5 juin au mercredi 10 juin 2026 : lundi, mardi, mercredi = 3 jours ouvrés
    expect(businessDaysBetween(new Date("2026-06-05T10:00:00Z"), new Date("2026-06-10T10:00:00Z"))).toBe(3);
    // échéance au lundi 8 juin : en retard de 2 jours ouvrés le mercredi 10 juin
    expect(latenessDays(new Date("2026-06-08T10:00:00Z"), new Date("2026-06-10T10:00:00Z"))).toBe(2);
    expect(latenessDays(new Date("2026-06-12T10:00:00Z"), new Date("2026-06-10T10:00:00Z"))).toBe(0);
    expect(latenessDays(null, new Date("2026-06-10T10:00:00Z"))).toBe(0);
  });
  it("calcule la date limite d'instruction en jours ouvrés, ou reprend celle de la base", () => {
    expect(addBusinessDays(new Date("2026-06-05T10:00:00Z"), 3).toISOString().slice(0, 10)).toBe("2026-06-10");
    const submitted = new Date("2026-06-05T10:00:00Z");
    expect(deadlineOf({ expiresAt: null, status: "SOUMISE", submittedAt: submitted, transmittedAt: null }, { responsableJours: 3, chefJours: 5 })?.toISOString().slice(0, 10)).toBe("2026-06-10");
    const fixed = new Date("2026-07-01T00:00:00Z");
    expect(deadlineOf({ expiresAt: fixed, status: "SOUMISE", submittedAt: submitted, transmittedAt: null }, { responsableJours: 3, chefJours: 5 })).toBe(fixed);
    expect(deadlineOf({ expiresAt: null, status: "ACCEPTEE_DURE", submittedAt: submitted, transmittedAt: null }, { responsableJours: 3, chefJours: 5 })).toBeNull();
  });
  it("valide une saisie : motif obligatoire, fin après début, jours requis", () => {
    const ok = { kind: "INDISPONIBILITE", recurrence: "HEBDOMADAIRE", weekdays: [3], startMinute: 840, endMinute: 1035, value: null, startsOn: null, endsOn: null, reason: "Enseignement dans un autre établissement." };
    expect(validateConstraintDraft(ok)).toEqual({});
    expect(validateConstraintDraft({ ...ok, reason: "" }).reason).toBeDefined();
    expect(validateConstraintDraft({ ...ok, endMinute: 800 }).endMinute).toBeDefined();
    expect(validateConstraintDraft({ ...ok, weekdays: [] }).weekdays).toBeDefined();
    expect(validateConstraintDraft({ ...ok, kind: "MAX_HEURES_JOUR", weekdays: [], startMinute: null, endMinute: null }).value).toBeDefined();
    expect(validateConstraintDraft({ ...ok, recurrence: "PONCTUELLE", startsOn: "2026-10-10", endsOn: "2026-10-01" }).endsOn).toBeDefined();
    expect(validateConstraintDraft({ ...ok, scope: "MATIERE", courseId: null }).courseId).toBeDefined();
    expect(validateConstraintDraft({ ...ok, scope: "TYPE_SEANCE" }).sessionKind).toBeDefined();
    expect(validateConstraintDraft({ ...ok, scope: "GROUPE", groupId: "g1" })).toEqual({});
  });
});
