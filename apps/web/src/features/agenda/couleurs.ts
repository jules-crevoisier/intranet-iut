/** Couleurs vives par type de rendu (fond plein, texte blanc, contraste ≥ 4,5:1). Le type est toujours écrit. */
export const kindSolid: Record<string, string> = {
  SAE: "bg-[#c93d14]",
  PROJET: "bg-[#5b3ae0]",
  ORAL: "bg-[#b8275e]",
  DS: "bg-[#1a64b8]",
  TP_NOTE: "bg-[#0f7a4a]",
  CONTROLE_CONTINU: "bg-[#0b7072]",
  AUTRE: "bg-[#57536a]",
};
export const solidOf = (kind: string) => kindSolid[kind] ?? kindSolid.AUTRE!;

/**
 * Jours d'évènements de l'établissement (vacances, examens…) : fond pâle et texte de couleur normale pour rester lisible,
 * le nom de l'évènement en pastille de la teinte foncée. Classes écrites en toutes lettres pour que Tailwind les détecte.
 */
export const campusTint: Record<string, string> = {
  VACANCES: "bg-tint-mint text-fg",
  FERIE: "bg-tint-sand text-fg",
  FERMETURE: "bg-tint-sand text-fg",
  EXAMEN: "bg-tint-rose text-fg",
  SEMAINE_ENTREPRISE: "bg-tint-sky text-fg",
  AUTRE: "bg-tint-violet text-fg",
};

/** Pastille du nom de l'évènement, sur le premier jour de la période. */
export const campusLabel: Record<string, string> = {
  VACANCES: "bg-tint-mint-fg text-tint-mint",
  FERIE: "bg-tint-sand-fg text-tint-sand",
  FERMETURE: "bg-tint-sand-fg text-tint-sand",
  EXAMEN: "bg-tint-rose-fg text-tint-rose",
  SEMAINE_ENTREPRISE: "bg-tint-sky-fg text-tint-sky",
  AUTRE: "bg-tint-violet-fg text-tint-violet",
};

export const monthShort = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const monthLong = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
