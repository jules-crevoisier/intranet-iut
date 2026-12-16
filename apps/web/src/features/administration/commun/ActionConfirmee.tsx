"use client";

import { useState, useTransition } from "react";
import { Button, ConfirmDialog, showToast, type ButtonVariant } from "@/ui";
import type { EtatAction } from "./etat";

interface ActionConfirmeeProps {
  label: string;
  /** Nom accessible complet du bouton (précise la cible dans un tableau). */
  ariaLabel?: string;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  variant?: ButtonVariant;
  action: () => Promise<EtatAction>;
}

/** Bouton qui ouvre une confirmation puis exécute une Server Action (annulation, suppression, désactivation). */
export function ActionConfirmee({
  label,
  ariaLabel,
  title,
  description,
  confirmLabel,
  destructive = true,
  variant = "secondary",
  action,
}: ActionConfirmeeProps) {
  const [ouvert, setOuvert] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button variant={variant} aria-label={ariaLabel} isDisabled={pending} onPress={() => setOuvert(true)}>
        {label}
      </Button>
      <ConfirmDialog
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive={destructive}
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() =>
          startTransition(async () => {
            const r = await action();
            showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
          })
        }
      />
    </>
  );
}
