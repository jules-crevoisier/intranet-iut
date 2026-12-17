import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Dialog, DialogTrigger } from "@/ui";
import type { EtatAction } from "./etat";
import { FormAction } from "./FormAction";

interface DialogueModifierProps {
  /** Nom accessible complet du bouton, qui précise la cible dans un tableau. */
  ariaLabel: string;
  title: string;
  description?: string;
  action: (prev: EtatAction, formData: FormData) => Promise<EtatAction>;
  submitLabel?: string;
  /** Champs du formulaire ; l'identifiant de l'objet se passe en champ caché. */
  children: ReactNode;
  label?: string;
}

/** Bouton « Modifier » qui ouvre un formulaire prérempli dans une fenêtre de dialogue. */
export function DialogueModifier({ ariaLabel, title, description, action, submitLabel = "Enregistrer", children, label = "Modifier" }: DialogueModifierProps) {
  return (
    <DialogTrigger>
      <Button variant="secondary" aria-label={ariaLabel}>
        <Pencil aria-hidden className="size-4" />
        {label}
      </Button>
      <Dialog title={title} description={description}>
        <FormAction action={action} submitLabel={submitLabel}>
          {children}
        </FormAction>
      </Dialog>
    </DialogTrigger>
  );
}
