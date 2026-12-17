import { describe, expect, it } from "vitest";
import {
  busyInterval,
  companionViolations,
  checkRuleConsistency,
  dayTimeOptions,
  effectiveStatus,
  firstPossibleStart,
  isFree,
  isInWindows,
  parseWindows,
  itemType,
  suggestSlots,
  validateRequest,
  type CategoryRule,
  type Closure,
} from "./rules";
import { addDaysKey, dateKeyToUtc, formatDateTime, formatDuration, zonedParts, zonedToUtc } from "./tz";

const weekdays = [1, 2, 3, 4, 5];

const audiovisuel: CategoryRule = {
  categoryId: "av",
  categoryName: "Boîtiers caméra",
  maxDurationHours: 24,
  minNoticeHours: 24,
  windows: [{ weekdays, start: 540, end: 1020 }],
  maxItemsPerLoan: 1,
  maxItemsPerType: null,
  bookingUnit: "LIBRE",
  requiresValidation: true,
};
const vr: CategoryRule = {
  categoryId: "vr",
  categoryName: "Casques de réalité virtuelle",
  maxDurationHours: 168,
  minNoticeHours: 24,
  windows: [{ weekdays, start: 540, end: 1020 }],
  maxItemsPerLoan: 2,
  maxItemsPerType: null,
  bookingUnit: "CRENEAU",
  requiresValidation: true,
};

// Mardi 12 janvier 2027, 11 h à Paris (UTC+1).
const now = new Date("2027-01-12T10:00:00Z");
const paris = (key: string, h: number, m = 0) => dateKeyToUtc(key, h * 60 + m);

describe("fuseaux horaires", () => {
  it("convertit une heure locale en instant UTC, hiver comme été", () => {
    expect(paris("2027-01-13", 9).toISOString()).toBe("2027-01-13T08:00:00.000Z");
    expect(zonedToUtc(2027, 7, 13, 9 * 60).toISOString()).toBe("2027-07-13T07:00:00.000Z");
  });
  it("retrouve le jour de semaine local", () => {
    expect(zonedParts(paris("2027-01-16", 10)).weekday).toBe(6);
    expect(addDaysKey("2027-01-31", 1)).toBe("2027-02-01");
  });
  it("formate en français", () => {
    expect(formatDateTime(paris("2027-01-14", 9))).toBe("jeudi 14 janvier à 9 h");
    expect(formatDateTime(paris("2027-01-14", 9, 30))).toBe("jeudi 14 janvier à 9 h 30");
    expect(formatDuration(24)).toBe("1 jour");
    expect(formatDuration(168)).toBe("7 jours");
    expect(formatDuration(5)).toBe("5 h");
  });
});

describe("créneaux de prêt", () => {
  it("lit les créneaux en base et ignore les entrées invalides", () => {
    expect(parseWindows([{ weekdays: [1, 2], start: 540, end: 1020 }, { weekdays: [], start: 1, end: 2 }, "x", { weekdays: [9], start: 0, end: 10 }])).toEqual([
      { weekdays: [1, 2], start: 540, end: 1020 },
    ]);
    expect(parseWindows(null)).toEqual([]);
  });
  it("accepte un instant dans un créneau et refuse le week-end", () => {
    const w = audiovisuel.windows;
    expect(isInWindows(paris("2027-01-13", 9), w)).toBe(true);
    expect(isInWindows(paris("2027-01-13", 17, 30), w)).toBe(false);
    expect(isInWindows(paris("2027-01-16", 10), w)).toBe(false);
  });
  it("une liste vide ne restreint rien", () => {
    expect(isInWindows(paris("2027-01-16", 3), [])).toBe(true);
  });
  it("propose les heures du jour selon les créneaux de toutes les familles", () => {
    const opts = dayTimeOptions("2027-01-13", [audiovisuel], []);
    expect(opts[0]).toBe(540);
    expect(opts[opts.length - 1]).toBe(1020);
    expect(dayTimeOptions("2027-01-16", [audiovisuel], [])).toEqual([]);
  });
});

describe("délai minimum", () => {
  it("refuse une demande à moins de 24 h et indique le premier créneau possible", () => {
    const start = paris("2027-01-13", 9);
    const end = paris("2027-01-13", 17);
    const v = validateRequest({ start, end, now, rules: [audiovisuel], counts: { av: 1 }, closures: [] });
    const notice = v.find((x) => x.code === "notice");
    expect(notice).toBeDefined();
    expect(notice?.message).toContain("24 h");
    expect(notice?.message).toContain("mercredi 13 janvier à 11 h");
    expect(notice?.suggestion?.toISOString()).toBe(paris("2027-01-13", 11).toISOString());
  });
  it("accepte une demande qui respecte le délai", () => {
    const start = paris("2027-01-13", 11);
    const end = paris("2027-01-13", 17);
    expect(validateRequest({ start, end, now, rules: [audiovisuel], counts: { av: 1 }, closures: [] })).toEqual([]);
  });
  it("prend le délai le plus long des familles", () => {
    const long = { ...vr, minNoticeHours: 72 };
    const first = firstPossibleStart(now, [audiovisuel, long], []);
    expect(first?.toISOString()).toBe(paris("2027-01-15", 11).toISOString());
  });
  it("saute le week-end pour le premier créneau", () => {
    const friday = new Date("2027-01-15T14:00:00Z");
    const first = firstPossibleStart(friday, [audiovisuel], []);
    expect(first?.toISOString()).toBe(paris("2027-01-18", 9).toISOString());
  });
});

describe("durées", () => {
  it("refuse un audiovisuel de plus d'un jour", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-15", 17);
    const v = validateRequest({ start, end, now, rules: [audiovisuel], counts: { av: 1 }, closures: [] });
    expect(v.map((x) => x.code)).toContain("duration");
  });
  it("accepte une semaine de casque VR", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-21", 9);
    const v = validateRequest({ start, end, now, rules: [vr], counts: { vr: 1 }, closures: [] });
    expect(v).toEqual([]);
  });
  it("applique la durée la plus courte quand plusieurs familles sont mélangées", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-20", 9);
    const v = validateRequest({ start, end, now, rules: [audiovisuel, vr], counts: { av: 1, vr: 1 }, closures: [] });
    expect(v.filter((x) => x.code === "duration")).toHaveLength(1);
    expect(v.find((x) => x.code === "duration")?.message).toContain("Boîtiers caméra");
  });
  it("refuse un retour avant le retrait", () => {
    const v = validateRequest({ start: paris("2027-01-14", 12), end: paris("2027-01-14", 10), now, rules: [audiovisuel], counts: { av: 1 }, closures: [] });
    expect(v[0]?.code).toBe("order");
  });
});

describe("limites par type", () => {
  it("n'autorise qu'un seul boîtier par emprunt", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-14", 17);
    const v = validateRequest({ start, end, now, rules: [audiovisuel], counts: { av: 2 }, closures: [] });
    const err = v.find((x) => x.code === "max_items");
    expect(err?.message).toContain("un seul élément");
  });
  it("autorise jusqu'à la limite de la règle et pas au-delà", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-15", 9);
    expect(validateRequest({ start, end, now, rules: [vr], counts: { vr: 2 }, closures: [] })).toEqual([]);
    expect(validateRequest({ start, end, now, rules: [vr], counts: { vr: 3 }, closures: [] }).map((x) => x.code)).toContain("max_items");
  });
  it("refuse une demande vide", () => {
    const v = validateRequest({ start: paris("2027-01-14", 9), end: paris("2027-01-14", 12), now, rules: [], counts: {}, closures: [] });
    expect(v[0]?.code).toBe("empty");
  });
});

describe("horaires et fermetures", () => {
  const closure: Closure = { startsOn: "2027-01-14", endsOn: "2027-01-15", title: "Inventaire annuel", kind: "FERMETURE" };
  it("refuse un retrait un jour de fermeture", () => {
    const v = validateRequest({ start: paris("2027-01-14", 9), end: paris("2027-01-18", 9), now, rules: [vr], counts: { vr: 1 }, closures: [closure] });
    expect(v.map((x) => x.code)).toContain("closure");
    expect(v.find((x) => x.code === "closure")?.message).toContain("Inventaire annuel");
  });
  it("le premier créneau possible évite la fermeture", () => {
    const first = firstPossibleStart(new Date("2027-01-13T10:00:00Z"), [audiovisuel], [closure]);
    expect(first?.toISOString()).toBe(paris("2027-01-18", 9).toISOString());
  });
  it("refuse un retrait le week-end", () => {
    const v = validateRequest({ start: paris("2027-01-16", 10), end: paris("2027-01-16", 12), now, rules: [audiovisuel], counts: { av: 1 }, closures: [] });
    expect(v.map((x) => x.code)).toContain("window_start");
    expect(v.map((x) => x.code)).toContain("window_end");
  });
});

describe("conflits", () => {
  const busy = [{ start: paris("2027-01-14", 9), end: paris("2027-01-14", 17) }];
  it("détecte le chevauchement mais pas le bout à bout", () => {
    expect(isFree(busy, { start: paris("2027-01-14", 12), end: paris("2027-01-14", 14) })).toBe(false);
    expect(isFree(busy, { start: paris("2027-01-14", 17), end: paris("2027-01-15", 9) })).toBe(true);
    expect(isFree(busy, { start: paris("2027-01-13", 9), end: paris("2027-01-14", 9) })).toBe(true);
  });
  it("un prêt en retard occupe l'objet jusqu'à maintenant", () => {
    const i = busyInterval({ status: "SORTI", plannedStart: paris("2027-01-08", 9), plannedEnd: paris("2027-01-09", 9) }, now);
    expect(i.end).toEqual(now);
    const ok = busyInterval({ status: "VALIDE", plannedStart: paris("2027-01-14", 9), plannedEnd: paris("2027-01-15", 9) }, now);
    expect(ok.end).toEqual(paris("2027-01-15", 9));
  });
  it("propose les deux créneaux libres les plus proches pour la même durée", () => {
    const start = paris("2027-01-14", 9);
    const end = paris("2027-01-14", 17);
    const slots = suggestSlots({ start, end, now, rules: [audiovisuel], closures: [], busyByItem: [busy] });
    expect(slots).toHaveLength(2);
    for (const s of slots) {
      expect(isFree(busy, s)).toBe(true);
      expect(s.end.getTime() - s.start.getTime()).toBe(end.getTime() - start.getTime());
    }
    expect(slots[0]!.start.getTime()).toBeGreaterThan(paris("2027-01-14", 9).getTime());
  });
  it("le statut effectif passe en retard après l'échéance", () => {
    expect(effectiveStatus("SORTI", paris("2027-01-11", 9), now)).toBe("EN_RETARD");
    expect(effectiveStatus("SORTI", paris("2027-01-13", 9), now)).toBe("SORTI");
    expect(effectiveStatus("VALIDE", paris("2027-01-11", 9), now)).toBe("VALIDE");
  });
});

describe("cohérence d'une règle", () => {
  it("signale une durée ou un délai hors bornes", () => {
    expect(checkRuleConsistency({ maxDurationHours: 0, minNoticeHours: 0, windows: audiovisuel.windows, maxItemsPerLoan: 1 })).not.toEqual([]);
    expect(checkRuleConsistency({ maxDurationHours: 24, minNoticeHours: 24 * 20, windows: audiovisuel.windows, maxItemsPerLoan: 1 })).not.toEqual([]);
    expect(checkRuleConsistency({ maxDurationHours: 24, minNoticeHours: 24, windows: audiovisuel.windows, maxItemsPerLoan: 1 })).toEqual([]);
  });
});

describe("créneau proposé pour une séance", async () => {
  const { suggestAroundSession } = await import("./rules");
  it("retrait avant la séance et retour après", () => {
    const sessionStart = paris("2027-01-20", 14);
    const sessionEnd = paris("2027-01-20", 15, 30);
    const r = suggestAroundSession({ sessionStart, sessionEnd, now, rules: [audiovisuel], closures: [] });
    expect(r).not.toBeNull();
    expect(r!.start.getTime()).toBeLessThanOrEqual(sessionStart.getTime() - 2 * 3_600_000);
    expect(r!.end.getTime()).toBeGreaterThan(sessionEnd.getTime());
    expect(validateRequest({ ...r!, now, rules: [audiovisuel], counts: { av: 1 }, closures: [] })).toEqual([]);
  });
  it("renvoie null si le délai minimum rend le retrait impossible avant la séance", () => {
    const sessionStart = paris("2027-01-13", 9);
    expect(suggestAroundSession({ sessionStart, sessionEnd: paris("2027-01-13", 10, 30), now, rules: [audiovisuel], closures: [] })).toBeNull();
  });
});

describe("unité de réservation et plafond par type", () => {
  const demi: CategoryRule = {
    ...audiovisuel,
    categoryId: "dj",
    categoryName: "Éclairage",
    maxDurationHours: 48,
    maxItemsPerLoan: 6,
    maxItemsPerType: 1,
    bookingUnit: "DEMI_JOURNEE",
    windows: [
      { weekdays, start: 480, end: 720 },
      { weekdays, start: 780, end: 1080 },
    ],
  };
  it("accepte une demi-journée entière et refuse un horaire intermédiaire", () => {
    const ok = validateRequest({ start: paris("2027-01-14", 8), end: paris("2027-01-14", 12), now, rules: [demi], counts: { dj: 1 }, closures: [] });
    expect(ok).toEqual([]);
    const bad = validateRequest({ start: paris("2027-01-14", 9), end: paris("2027-01-14", 11), now, rules: [demi], counts: { dj: 1 }, closures: [] });
    expect(bad.map((v) => v.code)).toEqual(["unit", "unit"]);
  });
  it("ne propose que des débuts et fins de demi-journée", () => {
    expect(dayTimeOptions("2027-01-14", [demi], [], undefined, "start")).toEqual([480, 780]);
    expect(dayTimeOptions("2027-01-14", [demi], [], undefined, "end")).toEqual([720, 1080]);
    // Sans matériel choisi : l'heure doit convenir à au moins une famille, pas à toutes.
    expect(dayTimeOptions("2027-01-14", [demi, audiovisuel], [], undefined, "start", "any").length).toBeGreaterThan(0);
  });
  it("plafonne les éléments d'un même type", () => {
    const v = validateRequest({
      start: paris("2027-01-14", 8),
      end: paris("2027-01-14", 12),
      now,
      rules: [demi],
      counts: { dj: 2 },
      typeCounts: { dj: { "Batterie de rechange": 2 } },
      closures: [],
    });
    expect(v.map((x) => x.code)).toContain("max_per_type");
  });
  it("retire le numéro d'ordre du type", () => {
    expect(itemType("Batterie de rechange n°3")).toBe("Batterie de rechange");
    expect(itemType("Trépied")).toBe("Trépied");
  });
});

describe("companionViolations", () => {
  const familles = [
    { id: "cam", name: "Caméras", companionCategoryIds: [] },
    { id: "mic", name: "Micros", companionCategoryIds: [] },
    { id: "acc", name: "Accessoires", companionCategoryIds: ["cam", "mic"] },
  ];
  it("refuse un accessoire emprunté seul", () => {
    const v = companionViolations(["acc"], familles);
    expect(v).toHaveLength(1);
    expect(v[0].code).toBe("companion");
    expect(v[0].message).toContain("caméras, micros");
  });
  it("accepte un accessoire avec l'un de ses appareils", () => {
    expect(companionViolations(["acc", "mic"], familles)).toEqual([]);
  });
  it("ignore les familles sans compagne", () => {
    expect(companionViolations(["cam"], familles)).toEqual([]);
  });
});
