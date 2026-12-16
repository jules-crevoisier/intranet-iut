"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { showToast } from "@/ui";
import type { ActionResult } from "../action-types";

export interface RunStatus {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
}

/** Lance une Server Action, annonce le résultat (région d'état + notification) et rafraîchit la page. */
export function useRunner() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<RunStatus | null>(null);

  function run<T>(fn: () => Promise<ActionResult<T>>, onDone?: (r: ActionResult<T>) => void) {
    setStatus(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          setStatus({ ok: true, message: r.message });
          showToast({ title: r.message, tone: "success" });
          router.refresh();
        } else {
          setStatus({ ok: false, message: r.error, fieldErrors: r.fieldErrors });
        }
        onDone?.(r);
      } catch {
        setStatus({ ok: false, message: "L’opération a échoué. Réessayez dans un instant." });
      }
    });
  }

  return { pending, status, run, clear: () => setStatus(null) };
}

/** Message de résultat annoncé aux lecteurs d'écran, avec libellé explicite en plus de la couleur. */
export function StatusMessage({ status }: { status: RunStatus | null }) {
  return (
    <div role="status" aria-live="polite" className="min-h-0">
      {status ? (
        <p className={status.ok ? "text-success-fg" : "font-medium text-danger-fg"}>
          <span className="font-semibold">{status.ok ? "Enregistré. " : "Erreur. "}</span>
          {status.message}
        </p>
      ) : null}
    </div>
  );
}

export function fieldError(status: RunStatus | null, key: string): string | undefined {
  return status?.fieldErrors?.[key];
}
