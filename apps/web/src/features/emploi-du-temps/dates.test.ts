import { describe, expect, it } from "vitest";
import { addDays, formatRange, isoWeek, parisParts, parisToInstant, parseTime, weekStart, weekdayOf } from "./dates";

describe("dates à Paris", () => {
  it("convertit une heure d'été et une heure d'hiver", () => {
    expect(parisToInstant("2026-09-08", 8 * 60).toISOString()).toBe("2026-09-08T06:00:00.000Z");
    expect(parisToInstant("2026-12-08", 8 * 60).toISOString()).toBe("2026-12-08T07:00:00.000Z");
  });
  it("relit le jour et la minute locaux d'un instant, y compris près de minuit", () => {
    expect(parisParts(new Date("2026-09-08T22:30:00Z"))).toEqual({ ymd: "2026-09-09", minute: 30 });
    expect(parisParts(new Date("2026-09-08T06:00:00Z"))).toEqual({ ymd: "2026-09-08", minute: 480 });
  });
  it("revient à l'identique après un aller-retour", () => {
    for (const ymd of ["2026-03-29", "2026-10-25", "2026-01-02"]) {
      const back = parisParts(parisToInstant(ymd, 600));
      expect(back).toEqual({ ymd, minute: 600 });
    }
  });
  it("calcule le lundi, le jour de semaine et la semaine ISO", () => {
    expect(weekStart("2026-09-10")).toBe("2026-09-07");
    expect(weekdayOf("2026-09-13")).toBe(7);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(isoWeek("2026-09-07")).toEqual({ year: 2026, week: 37 });
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
  });
  it("lit et formate les heures", () => {
    expect(parseTime("09:45")).toBe(585);
    expect(parseTime("25:00")).toBeNull();
    expect(formatRange(480, 570)).toBe("8 h à 9 h 30");
  });
});
