"use client";

import { Printer } from "lucide-react";
import { Button } from "@/ui";

/** Ouvre la fenêtre d'impression : « Enregistrer au format PDF » produit le PDF du rapport. */
export function ImprimerRapport() {
  return (
    <Button onPress={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      Imprimer ou enregistrer en PDF
    </Button>
  );
}
