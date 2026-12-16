/**
 * Couleur d'identité de chaque module : une pastille pleine (icône blanche, contraste ≥ 3:1)
 * et une teinte douce pour les fonds. La couleur n'est qu'un repère : le nom du module est toujours écrit.
 */
export interface ModuleTheme {
  /** Fond plein de la pastille d'icône. */
  solid: string;
  /** Fond teinté d'un panneau et couleur de texte associée. */
  tint: string;
  tintFg: string;
}

const themes: Record<string, ModuleTheme> = {
  accueil: { solid: "bg-[#5132e0]", tint: "bg-tint-violet", tintFg: "text-tint-violet-fg" },
  actualites: { solid: "bg-[#e0662a]", tint: "bg-tint-coral", tintFg: "text-tint-coral-fg" },
  agenda: { solid: "bg-[#a3218f]", tint: "bg-tint-rose", tintFg: "text-tint-rose-fg" },
  "emploi-du-temps": { solid: "bg-[#1f72c9]", tint: "bg-tint-sky", tintFg: "text-tint-sky-fg" },
  cours: { solid: "bg-[#6a4ce8]", tint: "bg-tint-violet", tintFg: "text-tint-violet-fg" },
  materiel: { solid: "bg-[#bf6200]", tint: "bg-tint-sand", tintFg: "text-tint-sand-fg" },
  salles: { solid: "bg-[#138a54]", tint: "bg-tint-mint", tintFg: "text-tint-mint-fg" },
  previsionnel: { solid: "bg-[#0e8385]", tint: "bg-tint-teal", tintFg: "text-tint-teal-fg" },
  scolarite: { solid: "bg-[#cf3369]", tint: "bg-tint-rose", tintFg: "text-tint-rose-fg" },
  administration: { solid: "bg-[#57536a]", tint: "bg-surface-muted", tintFg: "text-fg-muted" },
};

const fallback: ModuleTheme = { solid: "bg-[#57536a]", tint: "bg-surface-muted", tintFg: "text-fg-muted" };

export function moduleTheme(id: string): ModuleTheme {
  return themes[id] ?? fallback;
}

/** Thème d'après une route : « /materiel/emprunts » → matériel. */
export function themeForHref(href: string): ModuleTheme {
  return moduleTheme(href.split("/")[1] || "accueil");
}
