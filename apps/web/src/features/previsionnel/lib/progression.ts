export interface ProgItem {
  id: string;
  position: number;
  kind: string;
  durationMinutes: number;
  title: string;
  isEvaluation: boolean;
}
export interface ProgDep {
  itemId: string;
  prerequisiteId: string;
}

export function sortItems<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position);
}

/** Déplace un élément à un index (base 0) dans une liste d'identifiants ; renvoie une nouvelle liste. */
export function moveTo(ids: string[], id: string, toIndex: number): string[] {
  const from = ids.indexOf(id);
  if (from < 0) return ids;
  const target = Math.max(0, Math.min(ids.length - 1, toIndex));
  if (target === from) return ids;
  const next = ids.filter((x) => x !== id);
  next.splice(target, 0, id);
  return next;
}

/** « Monter » (delta -1) ou « Descendre » (delta +1). */
export function moveBy(ids: string[], id: string, delta: number): string[] {
  const from = ids.indexOf(id);
  return from < 0 ? ids : moveTo(ids, id, from + delta);
}

/**
 * Cherche un cycle dans les dépendances (un prérequis est une arête itemId -> prerequisiteId).
 * Renvoie le chemin fermé (premier élément répété à la fin) ou null.
 */
export function findCycle(deps: ProgDep[]): string[] | null {
  const next = new Map<string, string[]>();
  for (const d of deps) next.set(d.itemId, [...(next.get(d.itemId) ?? []), d.prerequisiteId]);
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const visit = (n: string): string[] | null => {
    state.set(n, 1);
    stack.push(n);
    for (const m of next.get(n) ?? []) {
      if (state.get(m) === 1) return [...stack.slice(stack.indexOf(m)), m];
      if (!state.get(m)) {
        const c = visit(m);
        if (c) return c;
      }
    }
    stack.pop();
    state.set(n, 2);
    return null;
  };
  for (const n of next.keys()) {
    if (!state.get(n)) {
      const c = visit(n);
      if (c) return c;
    }
  }
  return null;
}

/** Dépendances dont le prérequis est placé après la séance qui en dépend. */
export function orderViolations(items: ProgItem[], deps: ProgDep[]): ProgDep[] {
  const pos = new Map(items.map((i) => [i.id, i.position]));
  return deps.filter((d) => {
    const a = pos.get(d.itemId);
    const b = pos.get(d.prerequisiteId);
    return a != null && b != null && b > a;
  });
}

export function totalMinutes(items: { durationMinutes: number }[]): number {
  return items.reduce((s, i) => s + i.durationMinutes, 0);
}

/** Écart en minutes entre la progression et le volume de la matière (positif = progression trop longue). */
export function durationGap(items: { durationMinutes: number }[], expectedHours: number): number {
  return Math.round(totalMinutes(items) - expectedHours * 60);
}

export function fmtDuration(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const m = Math.abs(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${sign}${h} h${r ? ` ${String(r).padStart(2, "0")}` : ""}`;
}
