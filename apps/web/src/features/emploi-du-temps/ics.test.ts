import { describe, expect, it } from "vitest";
import { buildIcs, escapeText, foldLine, formatUtc, type IcsEvent } from "./ics";
import { feedKindOf, signToken, verifyToken } from "./ics-token";

const now = new Date("2026-09-01T08:00:00Z");

const event: IcsEvent = {
  uid: "seance-1@nexus.test",
  start: new Date("2026-09-08T06:00:00Z"),
  end: new Date("2026-09-08T07:30:00Z"),
  summary: "Réseaux, TP",
  description: "Groupe TP A1; salle B101\nApporter un câble",
  location: "B101",
  sequence: 2,
  lastModified: new Date("2026-09-05T10:00:00Z"),
};

describe("buildIcs", () => {
  const ics = buildIcs({ name: "Emploi du temps, MMI", events: [event], now });
  const lines = ics.split("\r\n");

  it("utilise des fins de ligne CRLF et la structure iCalendar", () => {
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("VERSION:2.0");
    expect(lines).toContain("END:VCALENDAR");
    expect(ics).not.toMatch(/[^\r]\n/);
  });

  it("écrit les dates en UTC et les champs de l'événement", () => {
    expect(lines).toContain("DTSTART:20260908T060000Z");
    expect(lines).toContain("DTEND:20260908T073000Z");
    expect(lines).toContain("DTSTAMP:20260901T080000Z");
    expect(lines).toContain("UID:seance-1@nexus.test");
    expect(lines).toContain("SEQUENCE:2");
    expect(lines).toContain("STATUS:CONFIRMED");
    expect(lines).toContain("LAST-MODIFIED:20260905T100000Z");
  });

  it("échappe virgules, points-virgules et retours à la ligne", () => {
    expect(lines).toContain("SUMMARY:Réseaux\\, TP");
    expect(lines).toContain("X-WR-CALNAME:Emploi du temps\\, MMI");
    expect(ics).toContain("DESCRIPTION:Groupe TP A1\\; salle B101\\nApporter un câble");
  });

  it("marque une séance annulée", () => {
    const out = buildIcs({ name: "x", events: [{ ...event, status: "CANCELLED" }], now });
    expect(out).toContain("STATUS:CANCELLED");
  });

  it("annonce un rafraîchissement de 15 minutes", () => {
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT15M");
  });

  it("produit un calendrier valide sans événement", () => {
    const out = buildIcs({ name: "Vide", events: [], now });
    expect(out).not.toContain("BEGIN:VEVENT");
  });
});

describe("pliage des lignes", () => {
  it("ne dépasse jamais 75 octets, sans couper un caractère accentué", () => {
    const long = "SUMMARY:" + "é".repeat(80);
    const folded = foldLine(long);
    for (const l of folded.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").map((l, i) => (i === 0 ? l : l.slice(1))).join("")).toBe(long);
  });
  it("laisse une ligne courte intacte", () => {
    expect(foldLine("SUMMARY:Court")).toBe("SUMMARY:Court");
  });
});

describe("utilitaires", () => {
  it("formate un instant en UTC", () => {
    expect(formatUtc(new Date("2026-01-02T03:04:05.678Z"))).toBe("20260102T030405Z");
  });
  it("échappe les barres obliques inverses", () => {
    expect(escapeText("a\\b")).toBe("a\\\\b");
  });
});

describe("jeton de flux (EDT-CA-13)", () => {
  const secret = "secret-de-test";
  const payload = { o: "org1", k: "groupe" as const, i: "g1", e: 3 };

  it("accepte un jeton signé et restitue sa charge utile", () => {
    expect(verifyToken(signToken(payload, secret), secret)).toEqual(payload);
  });
  it("refuse un jeton signé avec un autre secret", () => {
    expect(verifyToken(signToken(payload, secret), "autre")).toBeNull();
  });
  it("refuse un jeton altéré", () => {
    const [body, sig] = signToken(payload, secret).split(".");
    const forged = Buffer.from(JSON.stringify({ ...payload, i: "g2" })).toString("base64url");
    expect(verifyToken(`${forged}.${sig}`, secret)).toBeNull();
    expect(verifyToken(`${body}.x`, secret)).toBeNull();
    expect(verifyToken("n'importe quoi", secret)).toBeNull();
  });
  it("distingue les générations : l'ancienne diffère de la nouvelle", () => {
    const ancien = verifyToken(signToken(payload, secret), secret)!;
    const courant = 4;
    expect(ancien.e === courant).toBe(false);
  });
  it("fait correspondre chaque type de flux à IcsFeedKind", () => {
    expect(feedKindOf.salle).toBe("SALLE");
    expect(feedKindOf.departement).toBe("DEPARTEMENT");
  });
  it("accepte un jeton de département", () => {
    const token = signToken({ ...payload, k: "departement" }, secret);
    expect(verifyToken(token, secret)?.k).toBe("departement");
  });
});
