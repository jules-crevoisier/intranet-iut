/** Extrait de recherche : texte avant, passage trouvé (mis en gras à l'affichage), texte après. */
export interface Snippet {
  before: string;
  match: string;
  after: string;
}

/** Retire la syntaxe Markdown courante pour obtenir un texte lisible. */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^:::.*$/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function makeSnippet(md: string, query: string, radius = 80): Snippet | null {
  const q = query.trim();
  if (!q) return null;
  const text = plainText(md);
  const idx = text.toLocaleLowerCase("fr").indexOf(q.toLocaleLowerCase("fr"));
  if (idx < 0) return null;
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + q.length + radius);
  return {
    before: (start > 0 ? "… " : "") + text.slice(start, idx),
    match: text.slice(idx, idx + q.length),
    after: text.slice(idx + q.length, end) + (end < text.length ? " …" : ""),
  };
}
