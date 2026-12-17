/** Disposition de l'accueil : colonnes, ordre et blocs masqués. Module pur (serveur et client). */

export const ZONES = ["gauche", "centre", "droite"] as const;
export type Zone = (typeof ZONES)[number];

export const zoneLabels: Record<Zone, string> = { gauche: "Colonne de gauche", centre: "Colonne centrale", droite: "Colonne de droite" };

export interface HomeLayout {
  zones: Record<Zone, string[]>;
  hidden: string[];
}

export interface BlockMeta {
  key: string;
  title: string;
  /** Colonne d'origine : sert tant que la personne n'a pas déplacé le bloc. */
  zone: Zone;
}

export const HOME_LAYOUT_KEY = "accueil.disposition";

const isZone = (z: string): z is Zone => (ZONES as readonly string[]).includes(z);

function keys(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string" && k.length > 0 && k.length <= 60) : [];
}

/** Lit une valeur enregistrée sans lui faire confiance : tout ce qui est inattendu est ignoré. */
export function parseLayout(raw: unknown): HomeLayout | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { zones?: unknown; hidden?: unknown };
  const z = (o.zones && typeof o.zones === "object" ? o.zones : {}) as Record<string, unknown>;
  const zones = { gauche: keys(z.gauche), centre: keys(z.centre), droite: keys(z.droite) };
  return { zones, hidden: keys(o.hidden) };
}

/** Disposition par défaut du rôle, dans l'ordre fourni. */
export function defaultLayout(available: BlockMeta[]): HomeLayout {
  const zones: Record<Zone, string[]> = { gauche: [], centre: [], droite: [] };
  for (const b of available) zones[b.zone].push(b.key);
  return { zones, hidden: [] };
}

/**
 * Confronte la disposition enregistrée aux blocs réellement disponibles (rôle, modules activés) :
 * un bloc disparu est retiré, un bloc nouveau rejoint sa colonne d'origine, aucun bloc n'apparaît deux fois.
 */
export function resolveLayout(available: BlockMeta[], saved: unknown): HomeLayout {
  const parsed = parseLayout(saved);
  if (!parsed) return defaultLayout(available);
  const known = new Map(available.map((b) => [b.key, b]));
  const seen = new Set<string>();
  const take = (list: string[]) =>
    list.filter((k) => {
      if (!known.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const zones: Record<Zone, string[]> = { gauche: take(parsed.zones.gauche), centre: take(parsed.zones.centre), droite: take(parsed.zones.droite) };
  const hidden = take(parsed.hidden);
  for (const b of available) {
    if (!seen.has(b.key)) {
      seen.add(b.key);
      zones[b.zone].push(b.key);
    }
  }
  return { zones, hidden };
}

/** Déplace un bloc vers une colonne, à une position donnée (fin si omise). Renvoie une nouvelle disposition. */
export function moveBlock(layout: HomeLayout, key: string, zone: Zone, index?: number): HomeLayout {
  if (!isZone(zone)) return layout;
  const zones: Record<Zone, string[]> = { gauche: [...layout.zones.gauche], centre: [...layout.zones.centre], droite: [...layout.zones.droite] };
  for (const z of ZONES) zones[z] = zones[z].filter((k) => k !== key);
  const at = index === undefined ? zones[zone].length : Math.max(0, Math.min(index, zones[zone].length));
  zones[zone].splice(at, 0, key);
  return { zones, hidden: layout.hidden.filter((k) => k !== key) };
}

/** Monte (-1) ou descend (+1) un bloc dans sa colonne. */
export function shiftBlock(layout: HomeLayout, key: string, delta: -1 | 1): HomeLayout {
  const zone = ZONES.find((z) => layout.zones[z].includes(key));
  if (!zone) return layout;
  const i = layout.zones[zone].indexOf(key);
  const j = i + delta;
  if (j < 0 || j >= layout.zones[zone].length) return layout;
  return moveBlock(layout, key, zone, j);
}

export function hideBlock(layout: HomeLayout, key: string): HomeLayout {
  const zones: Record<Zone, string[]> = { gauche: layout.zones.gauche.filter((k) => k !== key), centre: layout.zones.centre.filter((k) => k !== key), droite: layout.zones.droite.filter((k) => k !== key) };
  return { zones, hidden: layout.hidden.includes(key) ? layout.hidden : [...layout.hidden, key] };
}

export function zoneOf(layout: HomeLayout, key: string): Zone | null {
  return ZONES.find((z) => layout.zones[z].includes(key)) ?? null;
}
