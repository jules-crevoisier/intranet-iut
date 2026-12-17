/**
 * Lecture d'un export BookStack (JSON) ou d'un Markdown collé, sans accès à la base.
 * Correspondance : étagère → semestre, livre → espace de cours, chapitre → page parente,
 * page → page. Tout est importé en brouillon.
 */

import { TITLE_MAX, TITLE_MIN } from "./validation";
import { compter } from "@/lib/pluriel";

export type ImportFormat = "json" | "markdown";

export interface ImportPage {
  title: string;
  contentMd: string;
  children: ImportPage[];
}

export interface ImportBook {
  /** Clé stable dans l'import (rang du livre). */
  key: string;
  title: string;
  /** Nom de l'étagère d'origine, qui désigne le semestre. */
  shelf: string | null;
  /** Code de semestre (« S3 ») déduit du nom de l'étagère. */
  periodCode: string | null;
  pages: ImportPage[];
}

export interface ParsedImport {
  books: ImportBook[];
  warnings: string[];
}

export const IMPORT_MAX_CHARS = 900_000;
export const IMPORT_MAX_PAGES = 1500;

export class ImportError extends Error {}

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

/** Code de semestre dans un nom d'étagère : « S3 », « Semestre 3 », « BUT2 - S4 ». */
export function periodFromShelf(name: string | null): string | null {
  if (!name) return null;
  const m = /\bS\s?([1-6])\b/i.exec(name) ?? /semestre\s*([1-6])\b/i.exec(name);
  return m ? `S${m[1]}` : null;
}

function cleanTitle(raw: unknown, fallback: string, warnings: string[]): string {
  let t = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (t.length === 0) {
    warnings.push(`Un élément sans titre a été nommé « ${fallback} ».`);
    return fallback;
  }
  if (t.length < TITLE_MIN) t = `Page ${t}`;
  if (t.length > TITLE_MAX) {
    warnings.push(`Le titre « ${t.slice(0, 40)}… » a été raccourci à ${TITLE_MAX} caractères.`);
    t = t.slice(0, TITLE_MAX).trim();
  }
  return t;
}

/** Deux frères de même titre (à la casse près) : le second reçoit un numéro. */
function dedupeTitles(pages: ImportPage[]): void {
  const seen = new Map<string, number>();
  for (const p of pages) {
    const k = p.title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n > 1) p.title = `${p.title} (${n})`;
    dedupeTitles(p.children);
  }
}

export function countPages(pages: ImportPage[]): number {
  return pages.reduce((n, p) => n + 1 + countPages(p.children), 0);
}

/* ------------------------------------------------------------------ */
/* HTML vers Markdown (pages BookStack sans source Markdown)           */
/* ------------------------------------------------------------------ */

const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " " };

function decode(s: string): string {
  return s
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => entities[m] ?? m)
    .replace(/&#(\d{1,6});/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)));
}

/** Conversion volontairement simple : titres, paragraphes, listes, liens, images, code, emphase. */
export function htmlToMarkdown(html: string): string {
  let s = html.replace(/\r/g, "");
  s = s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, c: string) => `\n\n\`\`\`\n${decode(c.replace(/<[^>]+>/g, ""))}\n\`\`\`\n\n`);
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, l: string, c: string) => `\n\n${"#".repeat(Number(l))} ${c.replace(/<[^>]+>/g, "").trim()}\n\n`);
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /src\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "";
    const alt = /alt\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "";
    return src ? `![${decode(alt)}](${src})` : "";
  });
  s = s.replace(/<a\b[^>]*href\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h: string, c: string) => `[${c.replace(/<[^>]+>/g, "").trim()}](${h})`);
  s = s.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**");
  s = s.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*");
  s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");
  s = s.replace(/<li\b[^>]*>/gi, "\n- ").replace(/<\/li>/gi, "");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/(p|div|ul|ol|table|tr|blockquote)>/gi, "\n\n");
  s = s.replace(/<\/(td|th)>/gi, " | ");
  s = s.replace(/<[^>]+>/g, "");
  s = decode(s);
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Les titres du contenu commencent à « ## » : le titre de la page est déjà le niveau 1 de l'affichage. */
export function normalizeHeadings(md: string): string {
  let min = 7;
  let inFence = false;
  for (const line of md.split("\n")) {
    if (/^```/.test(line)) inFence = !inFence;
    const m = !inFence && /^(#{1,6})\s/.exec(line);
    if (m) min = Math.min(min, m[1]!.length);
  }
  if (min >= 7 || min === 2) return md;
  const shift = 2 - min;
  inFence = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^```/.test(line)) inFence = !inFence;
      const m = !inFence && /^(#{1,6})(\s.*)$/.exec(line);
      if (!m) return line;
      return `${"#".repeat(Math.min(6, Math.max(2, m[1]!.length + shift)))}${m[2]}`;
    })
    .join("\n");
}

/* ------------------------------------------------------------------ */
/* JSON                                                                */
/* ------------------------------------------------------------------ */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function jsonPage(node: Json, warnings: string[], stats: { noAlt: number; images: number }): ImportPage {
  const title = cleanTitle(node.name, "Page sans titre", warnings);
  let md = typeof node.markdown === "string" ? node.markdown : "";
  if (!md.trim()) {
    const html = typeof node.html === "string" ? node.html : typeof node.text === "string" ? node.text : "";
    md = html ? htmlToMarkdown(html) : "";
  }
  if (/!\[\]\(/.test(md)) stats.noAlt++;
  if (/!\[[^\]]*\]\(/.test(md)) stats.images++;
  return { title, contentMd: normalizeHeadings(md.trim()), children: [] };
}

function jsonBook(node: Json, key: string, shelf: string | null, warnings: string[]): ImportBook {
  const stats = { noAlt: 0, images: 0 };
  const title = cleanTitle(node.name, "Livre sans titre", warnings);
  const pages: ImportPage[] = [];
  const entries = arr(node.contents).length > 0 ? arr(node.contents) : [...arr(node.chapters), ...arr(node.pages)];
  for (const e of entries) {
    if (!isObj(e)) continue;
    if (e.type === "chapter" || Array.isArray(e.pages)) {
      const chapter = jsonPage(e, warnings, stats);
      if (!chapter.contentMd && typeof e.description === "string") chapter.contentMd = e.description.trim();
      for (const p of arr(e.pages)) if (isObj(p)) chapter.children.push(jsonPage(p, warnings, stats));
      pages.push(chapter);
    } else {
      pages.push(jsonPage(e, warnings, stats));
    }
  }
  dedupeTitles(pages);
  if (stats.images > 0) warnings.push(`« ${title} » : les images pointent encore vers BookStack ; vérifiez leur accessibilité après l’import.`);
  if (stats.noAlt > 0) warnings.push(`« ${title} » : ${compter(stats.noAlt, "page contient", "pages contiennent")} des images sans texte alternatif ; la publication sera refusée tant qu’il manque.`);
  return { key, title, shelf, periodCode: periodFromShelf(shelf), pages };
}

export function parseBookstackJson(text: string): ParsedImport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError("Ce texte n’est pas du JSON valide. Collez l’export JSON complet d’un livre ou d’une étagère.");
  }
  const warnings: string[] = [];
  const books: ImportBook[] = [];
  let n = 0;
  const addBook = (b: Json, shelf: string | null) => books.push(jsonBook(b, `livre-${++n}`, shelf, warnings));
  const addShelf = (sh: Json) => {
    const name = typeof sh.name === "string" ? sh.name : null;
    for (const b of [...arr(sh.books), ...arr(sh.shelves)]) if (isObj(b)) addBook(b, name);
  };
  const roots = Array.isArray(data) ? data : [data];
  for (const r of roots) {
    if (!isObj(r)) continue;
    if (Array.isArray(r.shelves)) for (const sh of r.shelves) if (isObj(sh)) addShelf(sh);
    if (Array.isArray(r.books)) addShelf(r);
    else if (Array.isArray(r.contents) || Array.isArray(r.pages) || Array.isArray(r.chapters)) addBook(r, typeof r.shelf === "string" ? r.shelf : null);
  }
  if (books.length === 0) throw new ImportError("Aucun livre reconnu : l’export doit contenir un livre (clé « contents ») ou une étagère (clé « books »).");
  finish(books);
  return { books, warnings };
}

/* ------------------------------------------------------------------ */
/* Markdown collé                                                      */
/* ------------------------------------------------------------------ */

/**
 * Convention : « Étagère : S3 » (ligne seule) avant les livres ; « # » = livre ; « ## » = chapitre ou page ;
 * « ### » = page d'un chapitre. Le contenu d'une page utilise les niveaux « #### » et suivants.
 */
export function parseBookstackMarkdown(text: string): ParsedImport {
  const warnings: string[] = [];
  const books: ImportBook[] = [];
  let shelf: string | null = null;
  let book: ImportBook | null = null;
  let chapter: ImportPage | null = null;
  let current: ImportPage | null = null;
  let buf: string[] = [];
  let inFence = false;
  let n = 0;

  const flush = () => {
    if (current) current.contentMd = buf.join("\n").trim();
    buf = [];
  };

  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (/^```/.test(line)) inFence = !inFence;
    const shelfLine = !inFence && /^\s*(?:étagère|etagere|shelf)\s*:\s*(.+?)\s*$/i.exec(line);
    if (shelfLine) {
      flush();
      current = null;
      shelf = shelfLine[1]!;
      continue;
    }
    const h = !inFence ? /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (!h) {
      if (current) buf.push(line);
      continue;
    }
    flush();
    const level = h[1]!.length;
    const title = cleanTitle(h[2], level === 1 ? "Livre sans titre" : "Page sans titre", warnings);
    if (level === 1) {
      book = { key: `livre-${++n}`, title, shelf, periodCode: periodFromShelf(shelf), pages: [] };
      books.push(book);
      chapter = null;
      current = null;
    } else if (!book) {
      throw new ImportError("Un titre de chapitre ou de page apparaît avant le premier livre (ligne commençant par « # »).");
    } else if (level === 2) {
      current = { title, contentMd: "", children: [] };
      book.pages.push(current);
      chapter = current;
    } else {
      const page: ImportPage = { title, contentMd: "", children: [] };
      if (chapter) chapter.children.push(page);
      else book.pages.push(page);
      current = page;
    }
  }
  flush();
  if (books.length === 0) throw new ImportError("Aucun livre reconnu : commencez chaque livre par une ligne « # Titre du livre ».");
  for (const b of books) {
    for (const p of b.pages) p.contentMd = normalizeHeadings(p.contentMd);
    for (const p of b.pages) for (const c of p.children) c.contentMd = normalizeHeadings(c.contentMd);
    dedupeTitles(b.pages);
  }
  finish(books);
  return { books, warnings };
}

function finish(books: ImportBook[]): void {
  const total = books.reduce((n, b) => n + countPages(b.pages), 0);
  if (total === 0) throw new ImportError("Les livres reconnus ne contiennent aucune page.");
  if (total > IMPORT_MAX_PAGES) throw new ImportError(`Import limité à ${IMPORT_MAX_PAGES} pages à la fois (${total} reconnues). Importez les livres en plusieurs fois.`);
}

export function parseImport(format: ImportFormat, text: string): ParsedImport {
  if (typeof text !== "string" || text.trim() === "") throw new ImportError("Collez d’abord le contenu à importer.");
  if (text.length > IMPORT_MAX_CHARS) throw new ImportError(`Le texte dépasse ${IMPORT_MAX_CHARS.toLocaleString("fr-FR")} caractères : importez les livres un par un.`);
  return format === "json" ? parseBookstackJson(text) : parseBookstackMarkdown(text);
}

/** Rapprochement d'un livre et d'une matière : le code de la matière apparaît dans le titre du livre. */
export function matchCourse<T extends { id: string; code: string }>(bookTitle: string, courses: T[]): T | null {
  const t = bookTitle.toLowerCase();
  const hits = courses.filter((c) => t.includes(c.code.toLowerCase()));
  if (hits.length === 0) return null;
  return hits.sort((a, b) => b.code.length - a.code.length)[0]!;
}
