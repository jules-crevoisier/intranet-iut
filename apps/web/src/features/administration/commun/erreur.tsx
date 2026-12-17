"use client";

import { Button, EmptyState } from "@/ui";

/** Contenu des error.tsx de route : état d'erreur avec nouvel essai. */
export function EtatErreur({ reset }: { reset: () => void }) {
  return (
    <EmptyState
      title="Impossible d’afficher cette page"
      description="Une erreur est survenue pendant le chargement des données. Réessayez dans un instant."
      action={<Button onPress={reset}>Réessayer</Button>}
    />
  );
}
