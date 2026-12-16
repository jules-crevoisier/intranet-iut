"use client";

import { StatusIcon } from "@/ui";
import type { ResultatAction } from "./actions";

/** Retour d'une action : annoncé aux lecteurs d'écran (statut ou alerte), avec icône et texte. */
export function FormMessage({ etat }: { etat: ResultatAction | null }) {
  if (!etat) return <div role="status" aria-live="polite" className="min-h-0" />;
  return (
    <p
      role={etat.ok ? "status" : "alert"}
      className={`flex items-start gap-2 rounded-md px-3 py-2 text-base ${etat.ok ? "bg-success-soft text-success-fg" : "bg-danger-soft text-danger-fg"}`}
    >
      <StatusIcon tone={etat.ok ? "success" : "danger"} className="mt-1 size-4" />
      <span>{etat.message}</span>
    </p>
  );
}
