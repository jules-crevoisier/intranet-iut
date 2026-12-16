"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/ui";

export default function Erreur({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Impossible d’afficher cette page"
      description="Une erreur est survenue en lisant les données de scolarité. Vos saisies enregistrées ne sont pas perdues. Réessayez, ou revenez plus tard."
      action={<Button onPress={reset}>Réessayer</Button>}
    />
  );
}
