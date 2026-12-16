"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="L’emploi du temps ne s’affiche pas"
      description="Une erreur est survenue pendant le chargement. Vos données ne sont pas perdues : réessayez, et prévenez l’administrateur si le problème persiste."
      action={<Button onPress={reset}>Réessayer</Button>}
    />
  );
}
