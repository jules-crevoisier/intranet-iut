import { describe, expect, it } from "vitest";
import { estExterne, extrait, libelleDatePublication, libellePeriode, paragraphes, urlValide } from "./format";

const maintenant = new Date("2026-12-16T10:00:00Z");

describe("extrait", () => {
  it("garde un texte court tel quel, sur une ligne", () => {
    expect(extrait("Bonjour\n\ntout le monde")).toBe("Bonjour tout le monde");
  });
  it("coupe au mot et ajoute des points de suspension", () => {
    const texte = "mot ".repeat(100);
    const e = extrait(texte, 50);
    expect(e.endsWith("…")).toBe(true);
    expect(e.length).toBeLessThanOrEqual(51);
    expect(e).not.toMatch(/mo…$/);
  });
  it("ne laisse pas de ponctuation avant la coupe", () => {
    expect(extrait("Une phrase, puis une autre phrase, puis la suite du texte", 30)).toBe("Une phrase, puis une autre…");
  });
});

describe("paragraphes", () => {
  it("sépare sur les lignes vides", () => {
    expect(paragraphes("A\nsuite\n\nB\r\n\r\n\r\nC")).toEqual(["A suite", "B", "C"]);
  });
});

describe("libelleDatePublication", () => {
  it("aujourd’hui et hier", () => {
    expect(libelleDatePublication(new Date("2026-12-16T07:30:00Z"), maintenant)).toBe("aujourd’hui");
    expect(libelleDatePublication(new Date("2026-12-15T16:45:00Z"), maintenant)).toBe("hier");
  });
  it("jour et mois sinon, avec l'année si elle diffère", () => {
    expect(libelleDatePublication(new Date("2026-12-10T08:30:00Z"), maintenant)).toBe("10 décembre");
    expect(libelleDatePublication(new Date("2025-12-10T08:30:00Z"), maintenant)).toBe("10 décembre 2025");
  });
  it("utilise le jour de Paris, pas celui d'UTC", () => {
    // 23 h 30 UTC le 15 = 0 h 30 à Paris le 16.
    expect(libelleDatePublication(new Date("2026-12-15T23:30:00Z"), maintenant)).toBe("aujourd’hui");
  });
});

describe("libellePeriode", () => {
  it("un seul jour", () => {
    expect(libellePeriode(new Date("2026-11-11T00:00:00Z"), new Date("2026-11-11T00:00:00Z"), maintenant)).toBe("11 novembre");
  });
  it("une période", () => {
    expect(libellePeriode(new Date("2026-12-19T00:00:00Z"), new Date("2026-12-24T00:00:00Z"), maintenant)).toBe("du 19 décembre au 24 décembre");
  });
  it("à cheval sur deux années : l'année de fin est précisée", () => {
    expect(libellePeriode(new Date("2026-12-19T00:00:00Z"), new Date("2027-01-03T00:00:00Z"), maintenant)).toBe("du 19 décembre au 3 janvier 2027");
  });
});

describe("liens", () => {
  it("détecte les liens externes", () => {
    expect(estExterne("https://moodle.example.org")).toBe(true);
    expect(estExterne("/actualites")).toBe(false);
  });
  it("valide les adresses", () => {
    expect(urlValide("https://mail.example.org/boite")).toBe(true);
    expect(urlValide("/salles")).toBe(true);
    expect(urlValide("javascript:alert(1)")).toBe(false);
    expect(urlValide("//evil.example.org")).toBe(false);
    expect(urlValide("pas une adresse")).toBe(false);
  });
});
