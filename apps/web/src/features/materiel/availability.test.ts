import { describe, expect, it } from "vitest";
import { dayAvailability, type BusySpan } from "./availability";
import { dateKeyToUtc } from "./tz";

const windows = [{ weekdays: [1, 2, 3, 4, 5], start: 540, end: 1020 }];
const at = (k: string, h: number) => dateKeyToUtc(k, h * 60);
const span = (k: string, pending = false): BusySpan => ({ start: at(k, 9), end: at(k, 17), pending });

describe("disponibilité par jour", () => {
  it("libre quand aucun exemplaire n'est pris", () => {
    expect(dayAvailability("2027-01-13", windows, [], [[], []]).state).toBe("libre");
  });
  it("partiel quand un exemplaire sur deux est pris", () => {
    const r = dayAvailability("2027-01-13", windows, [], [[span("2027-01-13")], []]);
    expect(r).toMatchObject({ state: "partiel", free: 1, total: 2 });
  });
  it("réservé quand tout est pris, en attente quand tout est seulement demandé", () => {
    expect(dayAvailability("2027-01-13", windows, [], [[span("2027-01-13")]]).state).toBe("reserve");
    expect(dayAvailability("2027-01-13", windows, [], [[span("2027-01-13", true)]]).state).toBe("attente");
  });
  it("fermé, vacances et week-end ont chacun un état distinct", () => {
    const closures = [
      { startsOn: "2027-02-01", endsOn: "2027-02-05", title: "Vacances d'hiver", kind: "VACANCES" },
      { startsOn: "2027-01-20", endsOn: "2027-01-20", title: "Inventaire", kind: "FERMETURE" },
    ];
    expect(dayAvailability("2027-02-02", windows, closures, [[]]).state).toBe("vacances");
    expect(dayAvailability("2027-01-20", windows, closures, [[]]).state).toBe("ferme");
    expect(dayAvailability("2027-01-16", windows, closures, [[]]).state).toBe("hors_horaires");
  });
  it("indisponible quand plus aucun exemplaire n'est en service", () => {
    expect(dayAvailability("2027-01-13", windows, [], []).state).toBe("panne");
  });
});
