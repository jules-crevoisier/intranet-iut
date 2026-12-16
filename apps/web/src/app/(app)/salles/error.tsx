"use client";

import { EtatErreur } from "@/features/administration/commun/erreur";

export default function Erreur({ reset }: { error: Error; reset: () => void }) {
  return <EtatErreur reset={reset} />;
}
