/** Opérations de texte de l'éditeur de cours : fonctions pures sur la valeur et la sélection. */

export interface Edit {
  value: string;
  from: number;
  to: number;
}

export function wrap(value: string, a0: number, b0: number, before: string, after: string, placeholder: string): Edit {
  // Les espaces et retours à la ligne en bordure de sélection (triple-clic) restent en dehors des marques.
  let a = a0;
  let b = b0;
  while (a < b && /\s/.test(value[a])) a++;
  while (b > a && /\s/.test(value[b - 1])) b--;
  if (a === b) {
    a = a0;
    b = a0;
  }
  const sel = value.slice(a, b);
  // Un second appui sur le même bouton retire la mise en forme (bascule).
  if (sel && value.slice(a - before.length, a) === before && value.slice(b, b + after.length) === after) {
    return { value: value.slice(0, a - before.length) + sel + value.slice(b + after.length), from: a - before.length, to: b - before.length };
  }
  const text = sel || placeholder;
  return { value: value.slice(0, a) + before + text + after + value.slice(b), from: a + before.length, to: a + before.length + text.length };
}

function lineBounds(value: string, a: number, b: number) {
  const start = value.lastIndexOf("\n", a - 1) + 1;
  const endIdx = value.indexOf("\n", b);
  return { start, end: endIdx === -1 ? value.length : endIdx };
}

/** Préfixe chaque ligne de la sélection ; si toutes l'ont déjà, le préfixe est retiré (bascule). */
export function prefixLines(value: string, a: number, b: number, make: (i: number) => string, placeholder: string, detect: RegExp): Edit {
  const { start, end } = lineBounds(value, a, b);
  const block = value.slice(start, end) || placeholder;
  const lines = block.split("\n");
  const all = lines.every((l) => detect.test(l));
  const text = (all ? lines.map((l) => l.replace(detect, "")) : lines.map((l, i) => make(i) + l.replace(/^(#{1,6} |[-*] |\d+\. |> )/, ""))).join("\n");
  return { value: value.slice(0, start) + text + value.slice(end), from: start, to: start + text.length };
}

export function setHeading(value: string, a: number, b: number, level: 2 | 3): Edit {
  const { start, end } = lineBounds(value, a, b);
  const line = value.slice(start, end);
  const marks = "#".repeat(level) + " ";
  const text = line.startsWith(marks) ? line.slice(marks.length) : marks + line.replace(/^#{1,6} /, "") || marks + "Titre";
  const out = line.length === 0 ? marks + (level === 2 ? "Titre de section" : "Sous-titre") : text;
  return { value: value.slice(0, start) + out + value.slice(end), from: start + (out.startsWith("#") ? marks.length : 0), to: start + out.length };
}

export function insertBlock(value: string, a: number, b: number, text: string, selectFrom: number, selectLen: number): Edit {
  const lead = a > 0 && value[a - 1] !== "\n" ? "\n\n" : a > 1 && value[a - 2] !== "\n" ? "\n" : "";
  const out = value.slice(0, a) + lead + text + value.slice(b);
  const from = a + lead.length + selectFrom;
  return { value: out, from, to: from + selectLen };
}

export function codeBlock(value: string, a: number, b: number, lang: string): Edit {
  const picked = value.slice(a, b);
  const body = picked.trim() ? picked : "// votre code";
  const head = "```" + lang + "\n";
  return insertBlock(value, a, b, head + body + "\n```\n", head.length, body.length);
}

export function table(value: string, a: number, b: number, cols: number, rows: number): Edit {
  const head = "| " + Array.from({ length: cols }, (_, i) => `Colonne ${i + 1}`).join(" | ") + " |";
  const sep = "| " + Array.from({ length: cols }, () => "---").join(" | ") + " |";
  const row = "| " + Array.from({ length: cols }, () => "Valeur").join(" | ") + " |";
  const text = [head, sep, ...Array.from({ length: rows }, () => row)].join("\n") + "\n";
  return insertBlock(value, a, b, text, 2, 9);
}

/** Entrée dans une liste : continue la liste ; sur un élément vide, la termine. Renvoie null hors liste. */
export function continueList(value: string, pos: number): Edit | null {
  const start = value.lastIndexOf("\n", pos - 1) + 1;
  const line = value.slice(start, pos);
  const m = /^(\s*)([-*]|\d+\.)\s(.*)$/.exec(line);
  if (!m) return null;
  if (m[3] === "") {
    return { value: value.slice(0, start) + value.slice(pos), from: start, to: start };
  }
  const next = /\d/.test(m[2]) ? `${parseInt(m[2], 10) + 1}.` : m[2];
  const ins = `\n${m[1]}${next} `;
  return { value: value.slice(0, pos) + ins + value.slice(pos), from: pos + ins.length, to: pos + ins.length };
}

/** Plus petite modification qui transforme `oldV` en `newV` : permet d'appliquer l'édition en gardant l'historique d'annulation du navigateur. */
export function diffEdit(oldV: string, newV: string) {
  let p = 0;
  const max = Math.min(oldV.length, newV.length);
  while (p < max && oldV[p] === newV[p]) p++;
  let s = 0;
  while (s < max - p && oldV[oldV.length - 1 - s] === newV[newV.length - 1 - s]) s++;
  return { from: p, to: oldV.length - s, text: newV.slice(p, newV.length - s) };
}

export interface OutlineItem {
  level: number;
  text: string;
  /** Position du début de la ligne dans le texte. */
  offset: number;
}

/** Plan de la page : titres hors blocs de code. */
export function outline(md: string): OutlineItem[] {
  const out: OutlineItem[] = [];
  let inCode = false;
  let offset = 0;
  for (const line of md.split("\n")) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    else if (!inCode) {
      const m = /^(#{1,4}) +(.+?)\s*#*\s*$/.exec(line);
      if (m) out.push({ level: m[1].length, text: m[2], offset });
    }
    offset += line.length + 1;
  }
  return out;
}

export function stats(md: string) {
  const words = md.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  return { words, minutes: Math.max(1, Math.round(words / 200)) };
}

export const codeLanguages = [
  { id: "", label: "Texte brut" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "js", label: "JavaScript" },
  { id: "ts", label: "TypeScript" },
  { id: "php", label: "PHP" },
  { id: "python", label: "Python" },
  { id: "sql", label: "SQL" },
  { id: "json", label: "JSON" },
  { id: "bash", label: "Terminal" },
];
