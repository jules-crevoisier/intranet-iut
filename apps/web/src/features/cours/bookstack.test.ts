import { describe, expect, it } from "vitest";
import { ImportError, countPages, htmlToMarkdown, matchCourse, normalizeHeadings, parseImport, periodFromShelf } from "./bookstack";
import { dateToParisLocal, parisLocalToDate } from "./format";
import { parsePublishAt } from "./validation";

const book = {
  name: "R3.01 Développement web",
  contents: [
    { type: "page", name: "Présentation", markdown: "# Objectifs\n\nTexte", html: "" },
    {
      type: "chapter",
      name: "HTML",
      description: "Les bases",
      pages: [
        { type: "page", name: "Balises", markdown: "", html: "<h1>Balises</h1><p>Un <strong>texte</strong> et <a href=\"https://x.fr\">un lien</a>.</p><ul><li>a</li><li>b</li></ul>" },
        { type: "page", name: "Balises", markdown: "Doublon" },
      ],
    },
  ],
};

describe("import BookStack", () => {
  it("lit un export JSON de livre : chapitre et page deviennent des pages, les titres en double sont numérotés", () => {
    const r = parseImport("json", JSON.stringify(book));
    expect(r.books).toHaveLength(1);
    const b = r.books[0]!;
    expect(b.title).toBe("R3.01 Développement web");
    expect(countPages(b.pages)).toBe(4);
    expect(b.pages[1]!.children.map((c) => c.title)).toEqual(["Balises", "Balises (2)"]);
    expect(b.pages[0]!.contentMd).toBe("## Objectifs\n\nTexte");
    expect(b.pages[1]!.children[0]!.contentMd).toContain("**texte**");
    expect(b.pages[1]!.children[0]!.contentMd).toContain("[un lien](https://x.fr)");
  });

  it("lit une étagère : le semestre vient du nom de l'étagère", () => {
    const r = parseImport("json", JSON.stringify({ name: "BUT2 - S3", books: [book] }));
    expect(r.books[0]!.shelf).toBe("BUT2 - S3");
    expect(r.books[0]!.periodCode).toBe("S3");
    expect(periodFromShelf("Semestre 4")).toBe("S4");
    expect(periodFromShelf("Archives")).toBeNull();
  });

  it("lit le Markdown collé : un H2 suivi de H3 est un chapitre, sinon une page", () => {
    const md = ["Étagère : S2", "# R2.03 Bases de données", "## Intro", "Du texte", "## Requêtes", "### SELECT", "Contenu", "```", "# pas un titre", "```", "### JOIN", "Suite"].join("\n");
    const r = parseImport("markdown", md);
    const b = r.books[0]!;
    expect(b.periodCode).toBe("S2");
    expect(b.pages.map((p) => p.title)).toEqual(["Intro", "Requêtes"]);
    expect(b.pages[1]!.children.map((c) => c.title)).toEqual(["SELECT", "JOIN"]);
    expect(b.pages[1]!.children[0]!.contentMd).toContain("# pas un titre");
  });

  it("refuse un contenu vide, invalide ou sans livre", () => {
    expect(() => parseImport("json", "")).toThrow(ImportError);
    expect(() => parseImport("json", "{pas du json")).toThrow(ImportError);
    expect(() => parseImport("json", "{}")).toThrow(ImportError);
    expect(() => parseImport("markdown", "## Page orpheline")).toThrow(ImportError);
  });

  it("convertit le HTML et recale les niveaux de titres sur « ## »", () => {
    expect(htmlToMarkdown("<p>a &amp; b</p><br><p>c</p>")).toBe("a & b\n\nc");
    expect(normalizeHeadings("# A\n### B")).toBe("## A\n#### B");
    expect(normalizeHeadings("## A\n### B")).toBe("## A\n### B");
  });

  it("rapproche un livre de la matière dont le code figure dans son titre", () => {
    const courses = [{ id: "1", code: "R3.01" }, { id: "2", code: "R3.02" }];
    expect(matchCourse("R3.02 Autre", courses)?.id).toBe("2");
    expect(matchCourse("Sans code", courses)).toBeNull();
  });
});

describe("publication programmée", () => {
  it("lit et écrit l'heure de Paris, été comme hiver", () => {
    expect(parisLocalToDate("2026-07-01T10:00")!.toISOString()).toBe("2026-07-01T08:00:00.000Z");
    expect(parisLocalToDate("2026-12-01T10:00")!.toISOString()).toBe("2026-12-01T09:00:00.000Z");
    expect(dateToParisLocal(new Date("2026-12-01T09:00:00Z"))).toBe("2026-12-01T10:00");
    expect(parisLocalToDate("n'importe quoi")).toBeNull();
  });

  it("accepte l'absence de date, refuse une date invalide ou trop lointaine", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    expect(parsePublishAt(null, now)).toEqual({ ok: true, value: null });
    expect(parsePublishAt("", now)).toEqual({ ok: true, value: null });
    expect(parsePublishAt("2027-01-05T08:00", now).ok).toBe(true);
    expect(parsePublishAt("hier", now).ok).toBe(false);
    expect(parsePublishAt("2031-01-05T08:00", now).ok).toBe(false);
  });
});
