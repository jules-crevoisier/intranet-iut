"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/ui";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Le prévisionnel n’a pas pu être chargé"
      description="Une erreur est survenue en lisant les données. Vos modifications déjà enregistrées ne sont pas perdues."
      action={<Button onPress={reset}>Réessayer</Button>}
    />
  );
}
