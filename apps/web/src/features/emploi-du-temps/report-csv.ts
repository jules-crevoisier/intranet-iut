import type { NormalizedReport } from "./queries";

const cell = (v: string | number) => {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV du rapport de vérification : séparateur point-virgule, en-têtes, BOM pour l'ouverture dans un tableur français. */
export function reportToCsv(report: Pick<NormalizedReport, "regles" | "violations" | "derogations">): string {
  const rows: (string | number)[][] = [["Règle", "Nature", "Éléments contrôlés", "Violations"]];
  for (const r of report.regles) rows.push([r.libelle || r.regle, r.nature === "dure" ? "Règle dure" : "Contrainte souple", r.verifiee, r.violations]);
  rows.push([], ["Violation", "Règle", "Détail"]);
  for (const v of report.violations) rows.push(["Violation", v.regle, v.message]);
  rows.push([], ["Dérogation", "Règle", "Séance", "Motif", "Date"]);
  for (const d of report.derogations) rows.push(["Dérogation", d.rule, d.label, d.reason, d.at]);
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
