import { describe, expect, it } from "vitest";
import { codeBlock, continueList, diffEdit, outline, prefixLines, setHeading, stats, wrap } from "./editor-ops";

describe("éditeur de cours : opérations de texte", () => {
  it("met en gras puis retire le gras (bascule)", () => {
    const e = wrap("un mot ici", 3, 6, "**", "**", "x");
    expect(e.value).toBe("un **mot** ici");
    const back = wrap(e.value, e.from, e.to, "**", "**", "x");
    expect(back.value).toBe("un mot ici");
  });

  it("laisse les retours à la ligne de bordure hors des marques (triple-clic)", () => {
    const e = wrap("a\nmot\nb", 2, 6, "**", "**", "x");
    expect(e.value).toBe("a\n**mot**\nb");
  });

  it("insère un texte d'exemple sélectionné quand rien n'est sélectionné", () => {
    const e = wrap("", 0, 0, "*", "*", "texte");
    expect(e.value).toBe("*texte*");
    expect(e.value.slice(e.from, e.to)).toBe("texte");
  });

  it("bascule un titre de section", () => {
    const a = setHeading("Bonjour", 0, 0, 2);
    expect(a.value).toBe("## Bonjour");
    expect(setHeading(a.value, 0, 0, 2).value).toBe("Bonjour");
    expect(setHeading("## Bonjour", 0, 0, 3).value).toBe("### Bonjour");
  });

  it("transforme une liste à puces en liste numérotée sans cumuler les préfixes", () => {
    const bullets = prefixLines("a\nb", 0, 3, () => "- ", "x", /^- /);
    expect(bullets.value).toBe("- a\n- b");
    const num = prefixLines(bullets.value, 0, bullets.value.length, (i) => `${i + 1}. `, "x", /^\d+\. /);
    expect(num.value).toBe("1. a\n2. b");
  });

  it("insère un bloc de code avec son langage et sélectionne le contenu", () => {
    const e = codeBlock("texte", 5, 5, "html");
    expect(e.value).toBe("texte\n\n```html\n// votre code\n```\n");
    expect(e.value.slice(e.from, e.to)).toBe("// votre code");
  });

  it("continue une liste avec Entrée et la termine sur un élément vide", () => {
    expect(continueList("- un", 4)?.value).toBe("- un\n- ");
    expect(continueList("1. un", 5)?.value).toBe("1. un\n2. ");
    expect(continueList("- un\n- ", 7)?.value).toBe("- un\n");
    expect(continueList("paragraphe", 10)).toBeNull();
  });

  it("calcule la plus petite modification", () => {
    expect(diffEdit("abcdef", "abXYef")).toEqual({ from: 2, to: 4, text: "XY" });
    expect(diffEdit("abc", "abc")).toEqual({ from: 3, to: 3, text: "" });
  });

  it("établit le plan sans les faux titres des blocs de code", () => {
    const md = "# Titre\ntexte\n```bash\n# commentaire\n```\n## Partie";
    expect(outline(md).map((o) => [o.level, o.text])).toEqual([[1, "Titre"], [2, "Partie"]]);
  });

  it("compte les mots hors code et estime la lecture", () => {
    expect(stats("un deux trois ```x y z``` quatre")).toEqual({ words: 4, minutes: 1 });
  });
});
