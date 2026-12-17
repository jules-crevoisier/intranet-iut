"use client";

import { Printer } from "lucide-react";
import { Button } from "@/ui";

export function ImprimerDocument() {
  return (
    <Button onPress={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      Imprimer ou enregistrer en PDF
    </Button>
  );
}
