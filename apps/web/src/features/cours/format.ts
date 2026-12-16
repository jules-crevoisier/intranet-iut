const TZ = "Europe/Paris";

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: TZ }).format(d);
}

export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: TZ }).format(d);
}

export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: TZ }).format(d);
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export const sessionKindLabels: Record<string, string> = {
  CM: "Cours magistral",
  TD: "Travaux dirigés",
  TP: "Travaux pratiques",
  PTUT: "Projet tutoré",
  EVALUATION: "Évaluation",
  SAE: "SAÉ",
  AUTRE: "Séance",
};
