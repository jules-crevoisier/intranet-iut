import { ajouterJours, dateValide, parisVersUtc } from "@/features/salles/temps";

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export interface FiltreAudit {
  action: string;
  entite: string | undefined;
  du: string | undefined;
  au: string | undefined;
  /** Condition Prisma (hors organisation) correspondant aux filtres. */
  condition: {
    action?: { contains: string; mode: "insensitive" };
    entityType?: string;
    createdAt?: { gte?: Date; lt?: Date };
  };
}

/** Filtres du journal d'audit lus dans l'adresse : mêmes paramètres pour l'écran et pour l'export CSV. Les dates sont des jours de Paris. */
export function lireFiltreAudit(p: Record<string, string | string[] | undefined>): FiltreAudit {
  const action = un(p.action)?.trim() ?? "";
  const entite = un(p.entite);
  const du = un(p.du);
  const au = un(p.au);
  const debut = dateValide(du) ? parisVersUtc(du, "00:00") : null;
  const fin = dateValide(au) ? parisVersUtc(ajouterJours(au, 1), "00:00") : null;
  return {
    action,
    entite,
    du,
    au,
    condition: {
      ...(action ? { action: { contains: action, mode: "insensitive" as const } } : {}),
      ...(entite && entite !== "tous" ? { entityType: entite } : {}),
      ...(debut || fin ? { createdAt: { ...(debut ? { gte: debut } : {}), ...(fin ? { lt: fin } : {}) } } : {}),
    },
  };
}

/** Cellule CSV : guillemets doublés, et neutralisation des formules (=, +, -, @) interprétées par les tableurs. */
export function cellulesCsv(valeur: unknown): string {
  let s = valeur === null || valeur === undefined ? "" : typeof valeur === "string" ? valeur : JSON.stringify(valeur);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV à séparateur point-virgule (tableur français), fins de ligne CRLF, précédé d'un BOM UTF-8. */
export function construireCsv(entetes: readonly string[], lignes: readonly (readonly unknown[])[]): string {
  return `﻿${[entetes, ...lignes].map((l) => l.map(cellulesCsv).join(";")).join("\r\n")}\r\n`;
}
