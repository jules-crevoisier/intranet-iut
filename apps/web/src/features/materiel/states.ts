/** Libellés d'état (jamais un code brut) et repères de statut. Fonctions pures. */

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

/** Un prêt annulé par l'emprunteur est stocké « refusé » avec ce début de motif (pas de statut dédié en base). */
export const CANCEL_NOTE = "Annulé par l’emprunteur";

export function isCancelled(status: string, decisionNote: string | null | undefined): boolean {
  return status === "REFUSE" && !!decisionNote && decisionNote.startsWith(CANCEL_NOTE);
}

export interface LoanState {
  label: string;
  tone: Tone;
}

export function loanState(
  status: string,
  opts: { cancelled?: boolean; withReserves?: boolean } = {},
): LoanState {
  switch (status) {
    case "DEMANDE":
      return { label: "Demandé, en attente de validation", tone: "warning" };
    case "VALIDE":
      return { label: "Validé, à retirer", tone: "info" };
    case "SORTI":
      return { label: "Remis", tone: "info" };
    case "EN_RETARD":
      return { label: "En retard", tone: "danger" };
    case "RENDU":
      return opts.withReserves ? { label: "Rendu avec réserves", tone: "warning" } : { label: "Rendu", tone: "success" };
    case "REFUSE":
      return opts.cancelled ? { label: "Annulé", tone: "neutral" } : { label: "Refusé", tone: "danger" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export const CONDITION_LABELS: Record<string, string> = {
  NEUF: "Neuf",
  BON: "Bon état",
  USE: "Usé",
  DEGRADE: "Dégradé",
  HORS_SERVICE: "Hors service",
};

export function conditionTone(c: string): Tone {
  if (c === "NEUF" || c === "BON") return "success";
  if (c === "USE") return "neutral";
  if (c === "DEGRADE") return "warning";
  return "danger";
}

export const ITEM_STATUS_LABELS: Record<string, string> = {
  DISPONIBLE: "En service",
  SORTI: "Sorti",
  MAINTENANCE: "En maintenance",
  RETIRE: "Retiré (archivé)",
};

export const INCIDENT_KIND_LABELS: Record<string, string> = {
  PANNE: "Panne",
  DEGRADATION: "Dégradation",
  PERTE: "Perte",
  VOL: "Vol",
  AUTRE: "Autre problème",
};

export const INCIDENT_STATUS_LABELS: Record<string, string> = {
  OUVERT: "Déclaré",
  EN_REPARATION: "Pris en charge",
  RESOLU: "Réparé",
  CLOS_SANS_SUITE: "Clos sans suite",
};

/** Un exemplaire est prêtable s'il est en service, non retiré, non hors service. */
export function isOperable(item: { status: string; condition: string }): boolean {
  return item.status !== "MAINTENANCE" && item.status !== "RETIRE" && item.condition !== "HORS_SERVICE";
}

/** Nom lisible d'un exemplaire : désignation et référence interne toujours ensemble. */
export function itemName(item: { label: string; inventoryNumber: string }): string {
  return `${item.label} (réf. ${item.inventoryNumber})`;
}

/** Code de retrait saisissable (doublure du QR code) : 8 derniers caractères de l'identifiant. */
export function loanCode(id: string): string {
  return id.slice(-8).toUpperCase();
}
