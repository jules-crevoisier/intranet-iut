/** Coloration syntaxique légère des blocs de code : sans dépendance, déterministe, adaptée aux langages d'un cours de MMI. */

export type TokenKind = "kw" | "str" | "com" | "num" | "tag" | "attr" | "fn" | null;
export interface Token {
  k: TokenKind;
  v: string;
}

const kw = (s: string) => new Set(s.split(" "));
const JS = kw("const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this null undefined true false void yield static get set interface type enum implements readonly public private protected as");
const PY = kw("def class return if elif else for while in not and or is import from as with try except finally raise pass break continue lambda None True False yield async await global self");
const PHP = kw("function return if else elseif foreach for while echo class new public private protected static use namespace try catch finally throw null true false array as extends implements fn match isset empty require include");
const SQL = kw("SELECT FROM WHERE AND OR NOT INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP JOIN LEFT RIGHT INNER OUTER ON GROUP BY ORDER LIMIT HAVING AS DISTINCT NULL PRIMARY KEY FOREIGN REFERENCES INDEX UNION COUNT SUM AVG MIN MAX LIKE IN IS BETWEEN select from where and or not insert into values update set delete create table join on group by order limit as distinct null");
const BASH = kw("if then else fi for do done while case esac function echo cd ls cat grep git npm pnpm node export sudo mkdir rm cp mv curl");

const keywordsFor: Record<string, Set<string>> = { js: JS, javascript: JS, jsx: JS, ts: JS, typescript: JS, tsx: JS, python: PY, py: PY, php: PHP, sql: SQL, bash: BASH, sh: BASH, shell: BASH };

function scan(code: string, re: RegExp, classify: (m: RegExpExecArray) => TokenKind): Token[] {
  const out: Token[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    if (m.index > last) out.push({ k: null, v: code.slice(last, m.index) });
    out.push({ k: classify(m), v: m[0] });
    last = m.index + m[0].length;
  }
  if (last < code.length) out.push({ k: null, v: code.slice(last) });
  return out;
}

function html(code: string): Token[] {
  // commentaires, balises (nom + attributs), chaînes entre guillemets.
  const re = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][\w:-]*)|(\s[\w:@-]+(?==))|("[^"]*"|'[^']*')|(\/?>)/g;
  return scan(code, re, (m) => (m[1] ? "com" : m[2] ? "tag" : m[3] ? "attr" : m[4] ? "str" : "tag"));
}

function css(code: string): Token[] {
  const re = /(\/\*[\s\S]*?\*\/)|("[^"]*"|'[^']*')|(#[0-9a-fA-F]{3,8}\b|-?\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms|deg|fr)?)|([.#]?[A-Za-z-]+(?=\s*:)|@[\w-]+)|([A-Za-z-]+(?=\())/g;
  return scan(code, re, (m) => (m[1] ? "com" : m[2] ? "str" : m[3] ? "num" : m[4] ? "attr" : "fn"));
}

function json(code: string): Token[] {
  const re = /("(?:[^"\\]|\\.)*"(?=\s*:))|("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;
  return scan(code, re, (m) => (m[1] ? "attr" : m[2] ? "str" : m[3] ? "num" : "kw"));
}

function generic(code: string, lang: string): Token[] {
  const words = keywordsFor[lang] ?? JS;
  const hash = lang === "python" || lang === "py" || lang === "bash" || lang === "sh" || lang === "shell";
  const sqlc = lang === "sql";
  const com = hash ? "#[^\\n]*" : sqlc ? "--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/" : "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/";
  const re = new RegExp(`(${com})|("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_$][\\w$]*)(?=\\()|([A-Za-z_$][\\w$]*)`, "g");
  return scan(code, re, (m) => (m[1] ? "com" : m[2] ? "str" : m[3] ? "num" : m[4] ? (words.has(m[4]) ? "kw" : "fn") : m[5] && words.has(m[5]) ? "kw" : null));
}

/** Découpe le code en jetons. Un langage inconnu ou vide reste du texte brut. */
export function highlight(code: string, lang: string | undefined): Token[] {
  const l = (lang ?? "").toLowerCase();
  if (!l || code.length > 20000) return [{ k: null, v: code }];
  if (l === "html" || l === "xml" || l === "svg" || l === "vue") return html(code);
  if (l === "css" || l === "scss") return css(code);
  if (l === "json") return json(code);
  if (l in keywordsFor) return generic(code, l);
  return [{ k: null, v: code }];
}
