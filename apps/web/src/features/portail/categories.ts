/** Catégories d'annonces : un libellé et une teinte chacune. La catégorie est toujours écrite, la couleur ne la porte jamais seule. */
export const CATEGORIES = [
  { id: "GENERAL", label: "Général", classe: "bg-tint-sky text-tint-sky-fg" },
  { id: "PEDAGOGIE", label: "Pédagogie", classe: "bg-tint-violet text-tint-violet-fg" },
  { id: "VIE_ETUDIANTE", label: "Vie étudiante", classe: "bg-tint-coral text-tint-coral-fg" },
  { id: "ADMINISTRATIF", label: "Administratif", classe: "bg-tint-sand text-tint-sand-fg" },
  { id: "EVENEMENT", label: "Évènement", classe: "bg-tint-mint text-tint-mint-fg" },
  { id: "URGENT", label: "Urgent", classe: "bg-tint-rose text-tint-rose-fg" },
] as const;

export type CategorieId = (typeof CATEGORIES)[number]["id"];

export const categorieDe = (id: string) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
export const estCategorie = (id: string): id is CategorieId => CATEGORIES.some((c) => c.id === id);

/** Mots-clés saisis à la main (séparés par des virgules) : minuscules, sans doublon, 6 au plus, 24 caractères chacun. */
export function analyserMotsCles(brut: string): { tags: string[]; erreur: string | null } {
  const tags = [...new Set(brut.split(/[,;\n]/).map((t) => t.trim().toLowerCase().replace(/\s+/g, "-").replace(/^#/, "")).filter(Boolean))];
  if (tags.some((t) => t.length > 24 || !/^[\p{L}\p{N}-]+$/u.test(t))) return { tags: [], erreur: "Un mot-clé comporte au plus 24 lettres, chiffres ou tirets." };
  if (tags.length > 6) return { tags: [], erreur: "Six mots-clés au plus." };
  return { tags, erreur: null };
}
