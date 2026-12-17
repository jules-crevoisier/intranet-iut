/** Analyse et mise en forme des paramètres de l'établissement (grille de créneaux, vocabulaire, règles). */
export interface Creneau {
  label: string;
  start: number;
  end: number;
}

export const minutesVersHeure = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function heureVersMinutes(h: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[1]) < 24 && Number(m[2]) < 60 ? v : null;
}

/** Une ligne par créneau : « M1 08:00-09:30 ». Les créneaux ne se chevauchent pas. */
export function analyserCreneaux(saisie: string): { valeur?: Creneau[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const creneaux: Creneau[] = [];
  const lignes = saisie.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lignes.length === 0) erreurs.push("Saisissez au moins un créneau.");
  lignes.forEach((l, i) => {
    const m = /^(\S+)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(l);
    if (!m) {
      erreurs.push(`Ligne ${i + 1} : format attendu « M1 08:00-09:30 ».`);
      return;
    }
    const start = heureVersMinutes(m[2]!);
    const end = heureVersMinutes(m[3]!);
    if (start === null || end === null) erreurs.push(`Ligne ${i + 1} : heure invalide.`);
    else if (end <= start) erreurs.push(`Ligne ${i + 1} : la fin doit suivre le début.`);
    else creneaux.push({ label: m[1]!, start, end });
  });
  const tries = [...creneaux].sort((a, b) => a.start - b.start);
  for (let i = 1; i < tries.length; i++)
    if (tries[i]!.start < tries[i - 1]!.end) erreurs.push(`Les créneaux ${tries[i - 1]!.label} et ${tries[i]!.label} se chevauchent.`);
  if (new Set(creneaux.map((c) => c.label)).size !== creneaux.length) erreurs.push("Deux créneaux portent le même nom.");
  return erreurs.length ? { erreurs } : { valeur: tries, erreurs };
}

export function creneauxVersTexte(c: Creneau[]): string {
  return c.map((x) => `${x.label} ${minutesVersHeure(x.start)}-${minutesVersHeure(x.end)}`).join("\n");
}

/** Une ligne par terme : « course = Ressource ». */
export function analyserVocabulaire(saisie: string): { valeur?: Record<string, string>; erreurs: string[] } {
  const erreurs: string[] = [];
  const v: Record<string, string> = {};
  saisie
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l, i) => {
      const m = /^([A-Za-z][A-Za-z0-9]*)\s*=\s*(.{1,60})$/.exec(l);
      if (!m) erreurs.push(`Ligne ${i + 1} : format attendu « clé = terme » (60 caractères au plus).`);
      else v[m[1]!] = m[2]!.trim();
    });
  return erreurs.length ? { erreurs } : { valeur: v, erreurs };
}

export function vocabulaireVersTexte(v: Record<string, string>): string {
  return Object.entries(v).map(([k, t]) => `${k} = ${t}`).join("\n");
}

export interface Regles {
  constraintDeadlineDays: number;
  maxHoursPerDay: number;
  lunchBreakMinutes: number;
  defaultSessionMinutes: number;
}

export const champsRegles: { cle: keyof Regles; libelle: string; min: number; max: number; aide: string }[] = [
  { cle: "constraintDeadlineDays", libelle: "Délai de dépôt des contraintes (jours)", min: 0, max: 120, aide: "Avant le début de la période." },
  { cle: "maxHoursPerDay", libelle: "Heures d’enseignement maximales par jour", min: 1, max: 12, aide: "Pour un enseignant ou un groupe." },
  { cle: "lunchBreakMinutes", libelle: "Pause méridienne minimale (minutes)", min: 0, max: 180, aide: "" },
  { cle: "defaultSessionMinutes", libelle: "Durée d’une séance par défaut (minutes)", min: 30, max: 300, aide: "" },
];

export function analyserRegles(brut: Record<string, string>): { valeur?: Regles; erreurs: string[] } {
  const erreurs: string[] = [];
  const v: Partial<Regles> = {};
  for (const c of champsRegles) {
    const n = Number(brut[c.cle]);
    if (!Number.isInteger(n) || n < c.min || n > c.max) erreurs.push(`${c.libelle} : entier entre ${c.min} et ${c.max}.`);
    else v[c.cle] = n;
  }
  return erreurs.length ? { erreurs } : { valeur: v as Regles, erreurs };
}
