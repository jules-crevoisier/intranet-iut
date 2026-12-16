"use client";

import { useTransition } from "react";
import type { EtatAction } from "@/features/administration/commun/etat";
import { Button, showToast, type ButtonVariant } from "@/ui";

/** Bouton qui exécute une Server Action sans confirmation (action réversible) et annonce le résultat. */
export function BoutonAction({ label, ariaLabel, action, variant = "secondary", isDisabled }: { label: string; ariaLabel: string; action: () => Promise<EtatAction>; variant?: ButtonVariant; isDisabled?: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant}
      aria-label={ariaLabel}
      isDisabled={pending || isDisabled}
      onPress={() =>
        startTransition(async () => {
          const r = await action();
          showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
        })
      }
    >
      {label}
    </Button>
  );
}
