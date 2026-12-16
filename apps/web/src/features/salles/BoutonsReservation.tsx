"use client";

import { Button, Dialog, DialogTrigger } from "@/ui";
import { ActionConfirmee } from "@/features/administration/commun/ActionConfirmee";
import { FormAction } from "@/features/administration/commun/FormAction";
import type { EtatAction } from "@/features/administration/commun/etat";
import { TextArea } from "@/ui";

interface Props {
  salle: string;
  objet: string;
  annuler?: () => Promise<EtatAction>;
  valider?: () => Promise<EtatAction>;
  refuser?: (prev: EtatAction, formData: FormData) => Promise<EtatAction>;
}

/** Actions d'une ligne de réservation : annuler, valider, refuser avec motif. Chaque bouton nomme sa cible. */
export function BoutonsReservation({ salle, objet, annuler, valider, refuser }: Props) {
  const cible = `${objet}, salle ${salle}`;
  return (
    <div className="flex flex-wrap gap-2">
      {valider ? (
        <ActionConfirmee
          label="Valider"
          ariaLabel={`Valider la réservation : ${cible}`}
          variant="primary"
          destructive={false}
          title="Valider cette réservation ?"
          description={`« ${objet} » en salle ${salle}. Le demandeur sera informé de la décision.`}
          confirmLabel="Valider"
          action={valider}
        />
      ) : null}
      {refuser ? (
        <DialogTrigger>
          <Button variant="secondary" aria-label={`Refuser la réservation : ${cible}`}>
            Refuser
          </Button>
          <Dialog title="Refuser cette réservation" description={`« ${objet} » en salle ${salle}. Le motif est obligatoire et sera conservé dans le journal.`}>
            <FormAction action={refuser} submitLabel="Refuser la réservation">
              <TextArea label="Motif du refus" name="motif" isRequired rows={3} />
            </FormAction>
          </Dialog>
        </DialogTrigger>
      ) : null}
      {annuler ? (
        <ActionConfirmee
          label="Annuler"
          ariaLabel={`Annuler la réservation : ${cible}`}
          title="Annuler cette réservation ?"
          description={`« ${objet} » en salle ${salle} sera annulée. Cette action ne peut pas être défaite : il faudra refaire une demande.`}
          confirmLabel="Annuler la réservation"
          action={annuler}
        />
      ) : null}
    </div>
  );
}
