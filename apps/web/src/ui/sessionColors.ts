/** Couleur par type de séance, partagée par l'accueil, l'emploi du temps et le cours du jour. Le type reste toujours écrit. */
export const sessionTint: Record<string, string> = {
  CM: "bg-tint-violet text-tint-violet-fg",
  TD: "bg-tint-sky text-tint-sky-fg",
  TP: "bg-tint-mint text-tint-mint-fg",
  SAE: "bg-tint-sand text-tint-sand-fg",
  PTUT: "bg-tint-sand text-tint-sand-fg",
  EVALUATION: "bg-tint-rose text-tint-rose-fg",
};
export const sessionTintOf = (kind: string) => sessionTint[kind] ?? "bg-surface-muted text-fg-muted";
