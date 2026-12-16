import { slugify } from "./markdown";

/** Plus petit dénominateur commun d'une page pour les opérations d'arbre. */
export interface TreePage {
  id: string;
  parentId: string | null;
  position: number;
  title: string;
}

export type TreeNode<T extends TreePage> = T & { children: TreeNode<T>[]; depth: number };

function byPosition<T extends TreePage>(a: T, b: T) {
  return a.position - b.position || a.title.localeCompare(b.title, "fr");
}

/**
 * Construit l'arbre. Une page dont le parent est absent (masqué ou supprimé) est écartée avec ses descendants :
 * on ne montre jamais une page sans son chemin.
 */
export function buildTree<T extends TreePage>(pages: T[]): TreeNode<T>[] {
  const nodes = new Map<string, TreeNode<T>>();
  for (const p of pages) nodes.set(p.id, { ...p, children: [], depth: 0 });
  const roots: TreeNode<T>[] = [];
  for (const n of nodes.values()) {
    if (n.parentId === null) roots.push(n);
    else nodes.get(n.parentId)?.children.push(n);
  }
  const sort = (list: TreeNode<T>[], depth: number) => {
    list.sort(byPosition);
    for (const n of list) {
      n.depth = depth;
      sort(n.children, depth + 1);
    }
  };
  sort(roots, 0);
  return roots;
}

/** Ordre de lecture : parcours en profondeur. */
export function flattenTree<T extends TreePage>(roots: TreeNode<T>[]): TreeNode<T>[] {
  const out: TreeNode<T>[] = [];
  const walk = (list: TreeNode<T>[]) => {
    for (const n of list) {
      out.push(n);
      walk(n.children);
    }
  };
  walk(roots);
  return out;
}

/** Précédent et suivant dans l'ordre de lecture. */
export function neighbours<T extends TreePage>(roots: TreeNode<T>[], id: string): { prev: TreeNode<T> | null; next: TreeNode<T> | null } {
  const flat = flattenTree(roots);
  const idx = flat.findIndex((n) => n.id === id);
  if (idx < 0) return { prev: null, next: null };
  return { prev: flat[idx - 1] ?? null, next: flat[idx + 1] ?? null };
}

/** Chemin des ancêtres, du plus haut à la page elle-même. */
export function ancestors<T extends TreePage>(pages: T[], id: string): T[] {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const chain: T[] = [];
  let cur = byId.get(id);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}

export function descendantIds(pages: TreePage[], id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const p of pages) {
      if (p.parentId === cur && !out.has(p.id)) {
        out.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return out;
}

function siblings<T extends TreePage>(pages: T[], parentId: string | null): T[] {
  return pages.filter((p) => p.parentId === parentId).sort(byPosition);
}

/** Renumérote 0..n-1 les pages d'un même parent selon l'ordre donné. */
function renumber<T extends TreePage>(pages: T[], parentId: string | null, orderedIds: string[]): T[] {
  const pos = new Map(orderedIds.map((id, i) => [id, i]));
  return pages.map((p) => (p.parentId === parentId && pos.has(p.id) ? { ...p, position: pos.get(p.id)! } : p));
}

/** Monte (-1) ou descend (+1) une page parmi ses frères. Retourne null si le déplacement est impossible. */
export function moveWithinParent<T extends TreePage>(pages: T[], id: string, delta: -1 | 1): T[] | null {
  const page = pages.find((p) => p.id === id);
  if (!page) return null;
  const sibs = siblings(pages, page.parentId);
  const idx = sibs.findIndex((p) => p.id === id);
  const target = idx + delta;
  if (target < 0 || target >= sibs.length) return null;
  const ids = sibs.map((p) => p.id);
  [ids[idx], ids[target]] = [ids[target]!, ids[idx]!];
  return renumber(pages, page.parentId, ids);
}

/** Déplace une page en dernière position d'un autre parent (null = racine). Refuse de la mettre sous elle-même. */
export function moveToParent<T extends TreePage>(pages: T[], id: string, newParentId: string | null): T[] | null {
  const page = pages.find((p) => p.id === id);
  if (!page || page.parentId === newParentId) return null;
  if (newParentId !== null) {
    if (newParentId === id || descendantIds(pages, id).has(newParentId)) return null;
    if (!pages.some((p) => p.id === newParentId)) return null;
  }
  const oldIds = siblings(pages, page.parentId)
    .filter((p) => p.id !== id)
    .map((p) => p.id);
  const newIds = [...siblings(pages, newParentId).map((p) => p.id), id];
  let next = pages.map((p) => (p.id === id ? { ...p, parentId: newParentId } : p));
  next = renumber(next, page.parentId, oldIds);
  next = renumber(next, newParentId, newIds);
  return next;
}

/** Pages dont la position ou le parent a changé entre deux états. */
export function changedPages<T extends TreePage>(before: T[], after: T[]): T[] {
  const old = new Map(before.map((p) => [p.id, p]));
  return after.filter((p) => {
    const o = old.get(p.id);
    return !o || o.position !== p.position || o.parentId !== p.parentId;
  });
}

/** Libellé d'un chemin pour le choix « Déplacer vers » (« Chapitre 1 › Exercices »). */
export function pathLabel<T extends TreePage>(pages: T[], id: string): string {
  return ancestors(pages, id)
    .map((p) => p.title)
    .join(" › ");
}

/** Slug unique parmi les frères : « exercices », « exercices-2 »... */
export function uniqueSlug(title: string, takenSlugs: Iterable<string>): string {
  const taken = new Set(takenSlugs);
  const base = slugify(title);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}
