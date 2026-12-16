"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/ui";
import { etatInitial, type EtatAction } from "./etat";
import { useFormulaire } from "./soumettre";

interface FormActionProps {
  action: (prev: EtatAction, formData: FormData) => Promise<EtatAction>;
  submitLabel: string;
  children: ReactNode;
  /** Bouton secondaire de confirmation affiché quand le serveur la demande. */
  confirmLabel?: string;
  className?: string;
}

/** Formulaire relié à une Server Action : retour d'état annoncé aux lecteurs d'écran, erreurs listées en texte. */
export function FormAction({ action, submitLabel, children, confirmLabel, className }: FormActionProps) {
  const [etat, formAction, pending] = useActionState(action, etatInitial);
  const f = useFormulaire(formAction, etat.ok);
  return (
    <form onSubmit={f} className={className ?? "flex flex-col gap-4"}>
      <p className="text-sm text-fg-muted">
        Les champs marqués d’un astérisque (<span className="font-bold text-danger-fg">*</span>) sont obligatoires.
      </p>
      {children}
      {etat.message ? (
        <div
          role={etat.ok ? "status" : "alert"}
          className={
            etat.ok
              ? "rounded-md bg-success-soft px-3 py-2 text-success-fg"
              : "rounded-md bg-danger-soft px-3 py-2 text-danger-fg"
          }
        >
          <p className="font-medium">{etat.ok ? "Fait : " : "Erreur : "}{etat.message}</p>
          {etat.erreurs?.length ? (
            <ul className="mt-1 list-disc pl-5">
              {etat.erreurs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isDisabled={pending}>
          {pending ? "Envoi en cours…" : submitLabel}
        </Button>
        {etat.confirmation && confirmLabel ? (
          <Button type="submit" name="confirmer" value="1" variant="secondary" isDisabled={pending}>
            {confirmLabel}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
