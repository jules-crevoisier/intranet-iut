/** Résultat commun des Server Actions du module : jamais d'exception pour une erreur attendue. */
export type ActionResult<T = undefined> =
  | ({ ok: true; message: string } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function fail(error: string, fieldErrors?: Record<string, string>): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  return { ok: false, error, fieldErrors };
}

export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}
