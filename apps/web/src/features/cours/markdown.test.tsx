import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownView } from "./MarkdownView";
import { checkPublishable, extractMateriel, extractToc, linkedSessionPositions, parseMarkdown, safeUrl } from "./markdown";

const html = (md: string) => renderToStaticMarkup(<MarkdownView source={md} />);

describe("rendu Markdown : sécurité XSS", () => {
  it("affiche le HTML saisi comme du texte, sans élément script", () => {
    const out = html("Bonjour <script>alert(1)</script> le monde");
    expect(out).not.toMatch(/<script/i);
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("n'interprète pas les attributs d'événement d'un HTML brut", () => {
    const out = html('<img src=x onerror="alert(1)"> et <a href="javascript:alert(1)" onclick="x()">lien</a>');
    expect(out).not.toMatch(/<img/i);
    expect(out).not.toMatch(/<a /i);
    expect(out).toContain("&lt;img src=x onerror=");
  });

  it("refuse les liens javascript:, data: et vbscript:, même obfusqués", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", " javascript:alert(1)", "data:text/html;base64,PHNjcmlwdD4=", "vbscript:msgbox(1)", "&#106;avascript:alert(1)", "//evil.example/x"]) {
      const out = html(`[cliquer](${bad.replace(/ /g, "%20").replace(/\t/g, "")})`);
      expect(out, bad).not.toMatch(/href="(javascript|data|vbscript)/i);
      expect(out, bad).not.toContain('href="//');
    }
    expect(safeUrl("java\nscript:alert(1)")).toBeNull();
    expect(safeUrl("\u0001javascript:alert(1)")).toBeNull();
  });

  it("garde le texte d'un lien refusé mais retire le lien", () => {
    const out = html("[mon texte](javascript:alert(1))");
    expect(out).toContain("mon texte");
    expect(out).not.toContain("<a");
  });

  it("refuse les images data: et javascript:, accepte http(s) et les chemins relatifs", () => {
    expect(html("![logo du site](data:image/svg+xml;base64,AAAA)")).not.toContain("<img");
    expect(html("![logo du site](javascript:alert(1))")).not.toContain("<img");
    expect(html("![logo du site](https://exemple.invalid/a.png)")).toContain('src="https://exemple.invalid/a.png"');
    expect(html("![logo du site](/images/a.png)")).toContain('src="/images/a.png"');
  });

  it("ne laisse pas une adresse sortir de son attribut", () => {
    const out = html('[x](https://exemple.invalid/"onmouseover="alert(1))');
    expect(out).not.toMatch(/\sonmouseover=/i);
    const out2 = html('![a"onerror="alert(1)](https://exemple.invalid/a.png)');
    expect(out2).not.toMatch(/\sonerror=/i);
  });

  it("échappe le code, les titres, les encadrés et les cellules de tableau", () => {
    const md = [
      "# Titre <b>gras</b>",
      "```html",
      "<script>alert(1)</script>",
      "```",
      ":::attention <img src=x onerror=alert(1)>",
      "<svg onload=alert(1)>",
      ":::",
      "| A | B |",
      "| --- | --- |",
      "| <script>x</script> | ok |",
    ].join("\n");
    const out = html(md);
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/<svg[^>]*onload/i);
    expect(out).toContain("&lt;svg onload=alert(1)&gt;");
    expect(out).not.toMatch(/<img/i);
  });

  it("ouvre les liens externes dans un nouvel onglet avec rel sécurisé et l'indique au lecteur d'écran", () => {
    const out = html("[site](https://exemple.invalid)");
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("s’ouvre dans un nouvel onglet");
  });

  it("résiste à une imbrication excessive sans planter", () => {
    const deep = "> ".repeat(200) + "texte";
    expect(() => html(deep)).not.toThrow();
    const stars = "*".repeat(500) + "a" + "*".repeat(500);
    expect(() => html(stars)).not.toThrow();
  });
});

describe("rendu Markdown : structure", () => {
  it("décale les titres : le titre de la page est le h1, le contenu commence à h2", () => {
    const out = html("# Introduction\n\n## Détail");
    expect(out).toContain("<h2");
    expect(out).toContain("<h3");
    expect(out).not.toContain("<h1");
  });

  it("produit listes, tableaux avec en-têtes, code avec bouton copier", () => {
    const out = html("- a\n- b\n\n1. un\n2. deux\n\n| H1 | H2 |\n| --- | --- |\n| x | y |\n\n```js\nconst a = 1;\n```");
    expect(out).toContain("<ul");
    expect(out).toContain("<ol");
    expect(out).toContain('scope="col"');
    expect(out).toContain("Copier");
    // Le code est coloré : « const » devient un mot-clé, le reste du texte est conservé.
    expect(out).toContain('<span class="tk-kw">const</span>');
    expect(out).toContain(" = ");
    expect(out).toContain('<span class="tk-num">1</span>');
  });

  it("rend les encadrés avec un libellé textuel et le bloc matériel avec lien vers /materiel", () => {
    const out = html(":::astuce\nUtilisez le clavier.\n:::\n\n:::materiel Caméra de reportage | Caméras\n");
    expect(out).toContain("Astuce");
    expect(out).toContain('href="/materiel?famille=Cam%C3%A9ras"');
  });

  it("extrait sommaire, matériel et séances liées", () => {
    const blocks = parseMarkdown("# A\n\n## B\n\n## B\n\n:::materiel Trépied\n\n:::seance 3\n");
    expect(extractToc(blocks).map((t) => t.id)).toEqual(["t-a", "t-b", "t-b-2"]);
    expect(extractMateriel(blocks)).toEqual([{ label: "Trépied", family: "Trépied" }]);
    expect(linkedSessionPositions("x\n:::seance 3\ny")).toEqual([3]);
  });

  it("gère les listes imbriquées", () => {
    const [list] = parseMarkdown("- a\n  - a1\n  - a2\n- b");
    expect(list?.t).toBe("list");
    if (list?.t === "list") {
      expect(list.items).toHaveLength(2);
      expect(list.items[0]!.some((b) => b.t === "list")).toBe(true);
    }
  });
});

describe("contrôle d'accessibilité avant publication", () => {
  it("refuse une image sans texte alternatif et la nomme (COU-CA-04)", () => {
    const issues = checkPublishable("## Titre\n\n![](schema.png)\n\n![ok c'est décrit](autre.png)");
    expect(issues).toHaveLength(1);
    expect(issues[0]!.code).toBe("image-alt");
    expect(issues[0]!.message).toContain("schema.png");
  });

  it("accepte une image décorative déclarée", () => {
    expect(checkPublishable('## T\n\n![](ornement.png "décoratif")')).toEqual([]);
  });

  it("détecte un titre qui saute un niveau", () => {
    expect(checkPublishable("## A\n\n#### B").map((i) => i.code)).toEqual(["heading-level"]);
    expect(checkPublishable("# A\n\n## B\n\n### C")).toEqual([]);
  });

  it("détecte un tableau sans en-tête", () => {
    expect(checkPublishable("| | |\n| --- | --- |\n| a | b |").map((i) => i.code)).toEqual(["table-header"]);
  });
});
