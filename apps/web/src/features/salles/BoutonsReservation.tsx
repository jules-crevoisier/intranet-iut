"use client";

import { Button, Dialog, DialogTrigger } from "@/ui";
import { ActionConfirmee } from "@/features/administration/commun/ActionConfirmee";
import { FormAction } from "@/features/administration/commun/FormAction";
import type { EtatAction } from "@/features/administration/commun/etat";
import { TextArea, TextField } from "@/ui";

interface Props {
  salle: string;
  objet: string;
  annuler?: () => Promise<EtatAction>;
  /** Annule toutes les occurrences à venir de la série. */
  annulerSerie?: () => Promise<EtatAction>;
  /** Valide toutes les occurrences en attente de la série qui ne sont pas en conflit. */
  validerSerie?: () => Promise<EtatAction>;
  valider?: () => Promise<EtatAction>;
  /** Modification du créneau, de l'objet et de l'effectif ; valeurs actuelles préremplies. */
  modifier?: { action: (prev: EtatAction, formData: FormData) => Promise<EtatAction>; date: string; debut: string; fin: string; effectif?: number | null; capacite?: number };
  refuser?: (prev: EtatAction, formData: FormData) => Promise<EtatAction>;
}

/** Actions d'une ligne de réservation : annuler, valider, refuser avec motif. Chaque bouton nomme sa cible. */
export function BoutonsReservation({ salle, objet, modifier, annuler, annulerSerie, validerSerie, valider, refuser }: Props) {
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
      {validerSerie ? (
        <ActionConfirmee
          label="Valider la série"
          ariaLabel={`Valider toute la série : ${cible}`}
          variant="secondary"
          destructive={false}
          title="Valider toute la série ?"
          description={`Les occurrences de « ${objet} » en salle ${salle} qui ne sont pas en conflit seront validées. Les autres restent en attente.`}
          confirmLabel="Valider la série"
          action={validerSerie}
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
      {modifier ? (
        <DialogTrigger>
          <Button variant="secondary" aria-label={`Modifier la réservation : ${cible}`}>
            Modifier
          </Button>
          <Dialog title="Modifier cette réservation" description={`Salle ${salle}. La disponibilité est revérifiée avant l’enregistrement.`}>
            <FormAction action={modifier.action} submitLabel="Enregistrer les modifications">
              <div className="grid gap-4 sm:grid-cols-[minmax(11rem,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <TextField label="Date" name="date" type="date" isRequired defaultValue={modifier.date} />
                <TextField label="Heure de début" name="debut" type="time" isRequired defaultValue={modifier.debut} />
                <TextField label="Heure de fin" name="fin" type="time" isRequired defaultValue={modifier.fin} />
              </div>
              <TextArea label="Objet de la réservation" name="objet" isRequired rows={2} defaultValue={objet} description="Entre 5 et 200 caractères." />
              <TextField
                label="Effectif attendu"
                name="effectif"
                type="number"
                inputMode="numeric"
                isRequired
                defaultValue={modifier.effectif != null ? String(modifier.effectif) : undefined}
                description={modifier.capacite ? `Capacité de la salle : ${modifier.capacite} places.` : undefined}
              />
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
      {annulerSerie ? (
        <ActionConfirmee
          label="Annuler la série"
          ariaLabel={`Annuler toute la série : ${cible}`}
          title="Annuler toute la série ?"
          description={`Toutes les occurrences à venir de « ${objet} » en salle ${salle} seront annulées. Cette action ne peut pas être défaite.`}
          confirmLabel="Annuler la série"
          action={annulerSerie}
        />
      ) : null}
    </div>
  );
}
