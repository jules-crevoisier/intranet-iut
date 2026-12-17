"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Cours : erreur</h1>
      <EmptyState
        icon={TriangleAlert}
        title="Les cours ne se sont pas affichés"
        description="Une erreur est survenue pendant le chargement. Vos contenus ne sont pas perdus : réessayez dans un instant."
        action={<Button onPress={reset}>Réessayer</Button>}
      />
    </div>
  );
}
