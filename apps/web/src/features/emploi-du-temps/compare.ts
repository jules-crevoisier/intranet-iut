import { formatInstant } from "./dates";

/** Séance d'un brouillon, identifiée par une clé stable entre brouillons (matière, type, groupes, rang). */
export interface CompareRow {
  key: string;
  label: string;
  startsAt: string;
  endsAt: string;
  room: string;
  teachers: string;
}

export interface Comparison {
  identical: number;
  onlyA: CompareRow[];
  onlyB: CompareRow[];
  changed: { key: string; label: string; a: CompareRow; b: CompareRow; differences: string[] }[];
}

/** Écarts séance par séance entre deux brouillons (EDT-CA-14). */
export function compareDrafts(a: CompareRow[], b: CompareRow[]): Comparison {
  const mapB = new Map(b.map((r) => [r.key, r]));
  const seen = new Set<string>();
  const result: Comparison = { identical: 0, onlyA: [], onlyB: [], changed: [] };
  for (const ra of a) {
    const rb = mapB.get(ra.key);
    if (!rb) {
      result.onlyA.push(ra);
      continue;
    }
    seen.add(ra.key);
    const differences: string[] = [];
    if (ra.startsAt !== rb.startsAt || ra.endsAt !== rb.endsAt) {
      differences.push(`horaire : ${formatInstant(new Date(ra.startsAt))} devient ${formatInstant(new Date(rb.startsAt))}`);
    }
    if (ra.room !== rb.room) differences.push(`salle : ${ra.room || "aucune"} devient ${rb.room || "aucune"}`);
    if (ra.teachers !== rb.teachers) differences.push(`enseignants : ${ra.teachers || "aucun"} devient ${rb.teachers || "aucun"}`);
    if (differences.length) result.changed.push({ key: ra.key, label: ra.label, a: ra, b: rb, differences });
    else result.identical++;
  }
  for (const rb of b) if (!seen.has(rb.key)) result.onlyB.push(rb);
  return result;
}
