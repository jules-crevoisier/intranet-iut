import { describe, expect, it } from "vitest";
import { highlight } from "./highlight";

const join = (t: { v: string }[]) => t.map((x) => x.v).join("");

describe("coloration syntaxique", () => {
  it("ne perd jamais un caractère du code d'origine", () => {
    const samples: [string, string][] = [
      ["js", "const a = 'x' + 12; // fin\nfunction f(b) { return `t${b}`; }"],
      ["html", '<!-- c --><div class="a" id=b>texte</div>'],
      ["css", ".a { color: #fff; margin: 0 1rem; } /* c */"],
      ["json", '{"a": [1, true, null], "b": "x"}'],
      ["python", "def f(x):\n    return x # fin"],
      ["sql", "SELECT * FROM t WHERE a = 'x' -- fin"],
    ];
    for (const [lang, code] of samples) expect(join(highlight(code, lang))).toBe(code);
  });

  it("repère mots-clés, chaînes, commentaires et nombres", () => {
    const t = highlight("const a = 'x'; // note\nlet b = 3", "js");
    const kinds = Object.fromEntries(t.filter((x) => x.k).map((x) => [x.v, x.k]));
    expect(kinds["const"]).toBe("kw");
    expect(kinds["'x'"]).toBe("str");
    expect(kinds["// note"]).toBe("com");
    expect(kinds["3"]).toBe("num");
  });

  it("laisse un langage inconnu en texte brut", () => {
    expect(highlight("a b", "klingon")).toEqual([{ k: null, v: "a b" }]);
    expect(highlight("a b", undefined)).toEqual([{ k: null, v: "a b" }]);
  });
});
