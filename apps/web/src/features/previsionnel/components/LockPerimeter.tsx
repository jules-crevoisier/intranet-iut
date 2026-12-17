"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog } from "@/ui";
import { lockPerimeter } from "../actions";
import { StatusMessage, useRunner } from "./useRunner";

/** Verrouillage d'un semestre : confirmation, puis liste des bloquants si le verrouillage est refusé. */
export function LockPerimeter({ periodId, periodCode, disabled }: { periodId: string; periodCode: string; disabled?: boolean }) {
  const { pending, status, run } = useRunner();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button variant="primary" isDisabled={pending || disabled} onPress={() => setOpen(true)}>
          <Lock aria-hidden /> Verrouiller le semestre {periodCode}
        </Button>
      </div>
      <StatusMessage status={status} />
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Verrouiller le semestre ${periodCode} ?`}
        description="Toutes les matières validées du semestre passent en lecture seule et sont prêtes pour la génération de l’emploi du temps. Un déverrouillage reste possible, avec motif journalisé."
        confirmLabel="Verrouiller"
        onConfirm={() => run(() => lockPerimeter(periodId))}
      />
    </div>
  );
}
