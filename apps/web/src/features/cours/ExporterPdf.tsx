"use client";

import { FileDown } from "lucide-react";
import { Button } from "@/ui";

/** Ouvre la fenêtre d'impression : « Enregistrer au format PDF » produit le PDF de la page, sans le menu ni le sommaire. */
export function ExporterPdf() {
  return (
    <Button variant="secondary" onPress={() => window.print()}>
      <FileDown aria-hidden />
      Exporter en PDF
    </Button>
  );
}
