"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/ui";

export default function MaterielError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Le matériel n’a pas pu être chargé"
      description="Une erreur est survenue en lisant les données. Réessayez dans un instant ; si le problème persiste, prévenez le gestionnaire."
      action={<Button onPress={reset}>Réessayer</Button>}
    />
  );
}
