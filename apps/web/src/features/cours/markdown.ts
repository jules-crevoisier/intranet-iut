/**
 * Rendu Markdown sûr, écrit à la main (aucune dépendance).
 *
 * Principe de sécurité : le texte n'est jamais converti en HTML. On produit un arbre typé (Block / Inline)
 * que React affiche ; tout caractère spécial est donc échappé par React, et le HTML saisi par l'auteur
 * apparaît comme du texte. Les adresses (liens, images) passent par `safeUrl` : seuls http, https, mailto
 * et les chemins relatifs sont admis (javascript:, data:, vbscript: sont refusés, y compris obfusqués).
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "image"; src: string | null; alt: string; decorative: boolean }
  | { t: "br" };

export type CalloutKind = "info" | "attention" | "astuce" | "exemple";

export type Block =
  | { t: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; id: string; c: Inline[]; text: string }
  | { t: "paragraph"; c: Inline[] }
  | { t: "code"; lang: string; v: string }
  | { t: "list"; ordered: boolean; start: number; items: Block[][] }
  | { t: "quote"; c: Block[] }
  | { t: "table"; head: Inline[][]; align: ("left" | "center" | "right" | null)[]; rows: Inline[][][] }
  | { t: "callout"; kind: CalloutKind; title: string; c: Block[] }
  | { t: "materiel"; label: string; family: string }
  | { t: "seance"; position: number }
  | { t: "hr" };

const MAX_DEPTH = 6;
const MAX_INLINE_DEPTH = 5;

/* ------------------------------------------------------------------ */
/* Adresses                                                            */
/* ------------------------------------------------------------------ */
/** Caractères de contrôle, espaces et caractères invisibles retirés avant d’analyser le schéma d’une adresse. */
const UNSAFE_CHARS = new RegExp("[\\u0000-\\u0020\\u007f-\\u009f\\u200b-\\u200f\\u2028\\u2029\\ufeff]", "g");


/**
 * Retourne l'adresse nettoyée si elle est sûre, sinon null.
 * Les caractères de contrôle et espaces sont retirés avant l'analyse du schéma (« java\nscript: »).
 */
export function safeUrl(raw: string, kind: "link" | "image" = "link"): string | null {
  const compact = raw.replace(UNSAFE_CHARS, "");
  if (!compact) return null;
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(compact);
  if (scheme) {
    const s = scheme[1]!.toLowerCase();
    const allowed = kind === "image" ? ["http", "https"] : ["http", "https", "mailto"];
    return allowed.includes(s) ? compact : null;
  }
  // Pas de schéma : chemin relatif, ancre ou requête. Une adresse relative au protocole (//hôte) est refusée.
  if (compact.startsWith("//") || compact.startsWith("\\")) return null;
  if (compact.includes(":") && !compact.startsWith("/") && !compact.startsWith("#") && !compact.startsWith("?")) return null;
  return compact;
}

/** Une adresse est externe si elle porte un schéma http(s). */
export function isExternalUrl(href: string): boolean {
  return /^https?:/i.test(href);
}

/* ------------------------------------------------------------------ */
/* Inline                                                              */
/* ------------------------------------------------------------------ */

function matchBracket(src: string, open: number): number {
  // src[open] === '[' ; retourne l'index du ']' correspondant ou -1.
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function matchLink(src: string, open: number): { text: string; url: string; title: string; end: number } | null {
  const close = matchBracket(src, open);
  if (close < 0 || src[close + 1] !== "(") return null;
  let depth = 0;
  let end = -1;
  for (let i = close + 1; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  const inner = src.slice(close + 2, end).trim();
  const m = /^(\S+)(?:\s+"([^"]*)")?$/.exec(inner) ?? /^(\S*)$/.exec(inner);
  if (!m) return null;
  return { text: src.slice(open + 1, close), url: m[1] ?? "", title: m[2] ?? "", end: end + 1 };
}

function findClose(src: string, from: number, marker: string): number {
  const ch = marker[0]!;
  for (let i = from; i < src.length; i++) {
    if (src[i] === "\\") {
      i++;
      continue;
    }
    if (src[i] === "`") {
      // Ne pas chercher à l'intérieur d'un code.
      const run = /^`+/.exec(src.slice(i))![0];
      const closeAt = src.indexOf(run, i + run.length);
      if (closeAt > 0) i = closeAt + run.length - 1;
      continue;
    }
    if (src.startsWith(marker, i) && !/\s/.test(src[i - 1] ?? "")) {
      if (marker.length === 1 && (src[i + 1] === ch || src[i - 1] === ch)) continue;
      if (ch === "_" && /[A-Za-z0-9]/.test(src[i + marker.length] ?? "")) continue;
      return i;
    }
  }
  return -1;
}

export function parseInline(src: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) {
      out.push({ t: "text", v: buf });
      buf = "";
    }
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === "\\" && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!|>~:<&"']/.test(src[i + 1]!)) {
      buf += src[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      const run = /^`+/.exec(src.slice(i))![0];
      const closeAt = src.indexOf(run, i + run.length);
      if (closeAt > 0) {
        flush();
        out.push({ t: "code", v: src.slice(i + run.length, closeAt).replace(/^ ([\s\S]*) $/, "$1") });
        i = closeAt + run.length;
        continue;
      }
      buf += run;
      i += run.length;
      continue;
    }
    if (ch === "!" && src[i + 1] === "[") {
      const m = matchLink(src, i + 1);
      if (m) {
        flush();
        const alt = m.text.replace(/\\(.)/g, "$1").trim();
        out.push({
          t: "image",
          src: safeUrl(m.url, "image"),
          alt,
          decorative: alt === "" && /^d[ée]coratif$/i.test(m.title.trim()),
        });
        i = m.end;
        continue;
      }
    }
    if (ch === "[" && depth < MAX_INLINE_DEPTH) {
      const m = matchLink(src, i);
      if (m) {
        flush();
        const href = safeUrl(m.url, "link");
        const children = parseInline(m.text, depth + 1);
        if (href) out.push({ t: "link", href, c: children });
        else out.push(...children);
        i = m.end;
        continue;
      }
    }
    if ((ch === "*" || ch === "_") && depth < MAX_INLINE_DEPTH) {
      const double = src[i + 1] === ch;
      const marker = double ? ch + ch : ch;
      const after = src[i + marker.length];
      const before = src[i - 1];
      const intraword = ch === "_" && before !== undefined && /[A-Za-z0-9]/.test(before);
      if (after !== undefined && !/\s/.test(after) && !intraword) {
        const close = findClose(src, i + marker.length, marker);
        if (close > i + marker.length) {
          flush();
          const c = parseInline(src.slice(i + marker.length, close), depth + 1);
          out.push({ t: double ? "strong" : "em", c });
          i = close + marker.length;
          continue;
        }
      }
    }
    if (ch === "\n") {
      if (/ {2,}$/.test(buf) || buf.endsWith("\\")) {
        buf = buf.replace(/( {2,}|\\)$/, "");
        flush();
        out.push({ t: "br" });
      } else buf += " ";
      i++;
      continue;
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

/** Texte brut d'un contenu inline (titres, alternatives). */
export function inlineText(nodes: Inline[]): string {
  return nodes
    .map((n) => {
      switch (n.t) {
        case "text":
        case "code":
          return n.v;
        case "strong":
        case "em":
        case "link":
          return inlineText(n.c);
        case "image":
          return n.alt;
        default:
          return " ";
      }
    })
    .join("");
}

/* ------------------------------------------------------------------ */
/* Blocs                                                               */
/* ------------------------------------------------------------------ */

export function slugify(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "section"
  );
}

const reFence = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/;
const reHeading = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const reHr = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const reList = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const reContainer = /^:::\s*(info|attention|astuce|exemple|materiel|seance)\b\s*(.*)$/i;
const reTableSep = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (s[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

function isBlockStart(line: string, next: string | undefined): boolean {
  return (
    reFence.test(line) ||
    reHeading.test(line) ||
    reHr.test(line) ||
    reContainer.test(line) ||
    /^ {0,3}>/.test(line) ||
    reList.test(line) ||
    (line.includes("|") && next !== undefined && next.includes("|") && reTableSep.test(next))
  );
}

const calloutTitles: Record<CalloutKind, string> = {
  info: "Information",
  attention: "Attention",
  astuce: "Astuce",
  exemple: "Exemple",
};

export const calloutLabels = calloutTitles;

type Ctx = { ids: Map<string, number> };

function parseBlocks(lines: string[], depth: number, ctx: Ctx): Block[] {
  const blocks: Block[] = [];
  if (depth > MAX_DEPTH) {
    // Au-delà de la profondeur admise, le reste est du texte brut.
    const text = lines.join("\n").trim();
    return text ? [{ t: "paragraph", c: [{ t: "text", v: text }] }] : [];
  }
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = reFence.exec(line);
    if (fence) {
      const marker = fence[1]!;
      const body: string[] = [];
      i++;
      while (i < lines.length) {
        const l = lines[i]!;
        if (new RegExp(`^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`).test(l)) {
          i++;
          break;
        }
        body.push(l);
        i++;
      }
      blocks.push({ t: "code", lang: fence[2] ?? "", v: body.join("\n") });
      continue;
    }

    const container = reContainer.exec(line);
    if (container) {
      const kind = container[1]!.toLowerCase();
      const rest = container[2]!.trim();
      if (kind === "materiel") {
        const [label, family] = rest.split("|").map((s) => s.trim());
        i++;
        if ((lines[i] ?? "").trim() === ":::") i++;
        if (label) blocks.push({ t: "materiel", label, family: family || label });
        continue;
      }
      if (kind === "seance") {
        i++;
        if ((lines[i] ?? "").trim() === ":::") i++;
        const n = parseInt(rest, 10);
        if (Number.isInteger(n) && n > 0) blocks.push({ t: "seance", position: n });
        continue;
      }
      const body: string[] = [];
      let inFence = false;
      i++;
      while (i < lines.length) {
        const l = lines[i]!;
        if (reFence.test(l)) inFence = !inFence;
        if (!inFence && l.trim() === ":::") {
          i++;
          break;
        }
        body.push(l);
        i++;
      }
      const k = kind as CalloutKind;
      blocks.push({ t: "callout", kind: k, title: rest || calloutTitles[k], c: parseBlocks(body, depth + 1, ctx) });
      continue;
    }

    const heading = reHeading.exec(line);
    if (heading) {
      const level = heading[1]!.length as 1 | 2 | 3 | 4 | 5 | 6;
      const c = parseInline(heading[2]!);
      const text = inlineText(c).trim();
      const base = `t-${slugify(text)}`;
      const n = (ctx.ids.get(base) ?? 0) + 1;
      ctx.ids.set(base, n);
      blocks.push({ t: "heading", level, id: n === 1 ? base : `${base}-${n}`, c, text });
      i++;
      continue;
    }

    if (reHr.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && lines[i + 1]!.includes("|") && reTableSep.test(lines[i + 1]!)) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]!).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? ("center" as const) : c.endsWith(":") ? ("right" as const) : c.startsWith(":") ? ("left" as const) : null,
      );
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i]!.trim() && lines[i]!.includes("|")) {
        const cells = splitRow(lines[i]!);
        rows.push(head.map((_, k) => parseInline(cells[k] ?? "")));
        i++;
      }
      blocks.push({ t: "table", head: head.map((h) => parseInline(h)), align: head.map((_, k) => align[k] ?? null), rows });
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i]!)) {
        body.push(lines[i]!.replace(/^ {0,3}> ?/, ""));
        i++;
      }
      blocks.push({ t: "quote", c: parseBlocks(body, depth + 1, ctx) });
      continue;
    }

    const li = reList.exec(line);
    if (li) {
      const baseIndent = li[1]!.length;
      const ordered = /\d/.test(li[2]!);
      const start = ordered ? parseInt(li[2]!, 10) : 1;
      const items: Block[][] = [];
      while (i < lines.length) {
        const m = reList.exec(lines[i]!);
        if (!m || m[1]!.length !== baseIndent || /\d/.test(m[2]!) !== ordered) break;
        const contentIndent = baseIndent + m[2]!.length + 1;
        const itemLines: string[] = [m[3]!];
        i++;
        while (i < lines.length) {
          const l = lines[i]!;
          if (!l.trim()) {
            // Ligne vide : la liste continue si la suite est indentée ou est un nouvel élément de même niveau.
            let j = i;
            while (j < lines.length && !lines[j]!.trim()) j++;
            const nxt = lines[j];
            if (nxt === undefined) break;
            const nm = reList.exec(nxt);
            const indented = nxt.length - nxt.trimStart().length >= contentIndent;
            if (indented || (nm && nm[1]!.length === baseIndent && /\d/.test(nm[2]!) === ordered)) {
              for (let k = i; k < j; k++) itemLines.push("");
              i = j;
              continue;
            }
            break;
          }
          const nm = reList.exec(l);
          if (nm && nm[1]!.length <= baseIndent) break;
          const lead = l.length - l.trimStart().length;
          if (lead < contentIndent && !nm && isBlockStart(l, lines[i + 1])) break;
          itemLines.push(l.slice(Math.min(lead, contentIndent)));
          i++;
        }
        items.push(parseBlocks(itemLines, depth + 1, ctx));
      }
      blocks.push({ t: "list", ordered, start, items });
      continue;
    }

    // Paragraphe
    const para: string[] = [line];
    i++;
    while (i < lines.length && lines[i]!.trim() && !isBlockStart(lines[i]!, lines[i + 1])) {
      para.push(lines[i]!);
      i++;
    }
    blocks.push({ t: "paragraph", c: parseInline(para.map((l) => l.trimStart()).join("\n")) });
  }
  return blocks;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  return parseBlocks(lines, 0, { ids: new Map() });
}

/* ------------------------------------------------------------------ */
/* Analyses                                                            */
/* ------------------------------------------------------------------ */

export interface TocEntry {
  level: number;
  id: string;
  text: string;
}

/** Sommaire de la page : titres de premier niveau du contenu. */
export function extractToc(blocks: Block[]): TocEntry[] {
  return blocks.filter((b): b is Extract<Block, { t: "heading" }> => b.t === "heading").map((b) => ({ level: b.level, id: b.id, text: b.text }));
}

function walkBlocks(blocks: Block[], visit: (b: Block) => void) {
  for (const b of blocks) {
    visit(b);
    if (b.t === "list") b.items.forEach((it) => walkBlocks(it, visit));
    else if (b.t === "quote" || b.t === "callout") walkBlocks(b.c, visit);
  }
}

function walkInlines(nodes: Inline[], visit: (n: Inline) => void) {
  for (const n of nodes) {
    visit(n);
    if (n.t === "strong" || n.t === "em" || n.t === "link") walkInlines(n.c, visit);
  }
}

function blockInlines(b: Block): Inline[][] {
  switch (b.t) {
    case "heading":
    case "paragraph":
      return [b.c];
    case "table":
      return [...b.head, ...b.rows.flat()];
    default:
      return [];
  }
}

export interface AccessibilityIssue {
  code: "image-alt" | "heading-level" | "table-header";
  message: string;
}

/**
 * Contrôle d'accessibilité bloquant la publication (spec 03) : image sans texte alternatif,
 * titre qui saute un niveau, tableau sans en-tête.
 */
export function checkPublishable(md: string): AccessibilityIssue[] {
  const blocks = parseMarkdown(md);
  const issues: AccessibilityIssue[] = [];
  let lastLevel = 0;
  walkBlocks(blocks, (b) => {
    if (b.t === "heading") {
      if ((lastLevel === 0 && b.level > 2) || (lastLevel > 0 && b.level > lastLevel + 1)) {
        issues.push({
          code: "heading-level",
          message: `Le titre « ${b.text} » saute un niveau (niveau ${b.level} après ${lastLevel === 0 ? "le début de la page" : `le niveau ${lastLevel}`}).`,
        });
      }
      lastLevel = b.level;
    }
    if (b.t === "table" && b.head.every((h) => inlineText(h).trim() === "")) {
      issues.push({ code: "table-header", message: "Un tableau n’a pas de ligne d’en-tête : renseignez la première ligne." });
    }
    for (const group of blockInlines(b)) {
      walkInlines(group, (n) => {
        if (n.t !== "image" || n.decorative) return;
        const len = n.alt.length;
        if (len < 3 || len > 250) {
          const name = n.src ? n.src.split("/").pop() || n.src : "adresse non valide";
          issues.push({
            code: "image-alt",
            message: `Image « ${name} » : le texte alternatif doit compter de 3 à 250 caractères (ou être déclarée décorative).`,
          });
        }
      });
    }
  });
  return issues;
}

/** Durée estimée de lecture en minutes (200 mots par minute, au moins 1). */
export function readingMinutes(md: string): number {
  const words = md.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Matériel cité dans le contenu (blocs « matériel à emprunter »). */
export function extractMateriel(blocks: Block[]): { label: string; family: string }[] {
  const out: { label: string; family: string }[] = [];
  walkBlocks(blocks, (b) => {
    if (b.t === "materiel") out.push({ label: b.label, family: b.family });
  });
  return out;
}

/** Numéros de séance de la progression auxquels la page est liée (directive « :::seance N »). */
export function linkedSessionPositions(md: string): number[] {
  const out: number[] = [];
  for (const m of md.matchAll(/^:::seance[ \t]+(\d{1,4})[ \t]*$/gim)) out.push(parseInt(m[1]!, 10));
  return out;
}

/** Adresse de la page matériel pour une famille (le module Matériel lit le paramètre `famille`). */
export function materielHref(family: string, sessionId?: string): string {
  const q = new URLSearchParams({ famille: family });
  if (sessionId) q.set("seance", sessionId);
  return `/materiel?${q.toString()}`;
}
