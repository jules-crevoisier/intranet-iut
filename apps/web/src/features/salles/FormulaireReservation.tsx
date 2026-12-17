import { FormAction } from "@/features/administration/commun/FormAction";
import { TextArea, TextField } from "@/ui";
import { creerReservation } from "./actions";

interface Props {
  salleId: string;
  capacite: number;
  date?: string;
  debut?: string;
  fin?: string;
  effectif?: string;
  objet?: string;
}

/** Formulaire court de réservation ponctuelle ; fonctionne au clavier seul (saisie jour / mois / année et heure sur 24 h). */
export function FormulaireReservation({ salleId, capacite, date, debut, fin, effectif, objet }: Props) {
  return (
    <FormAction action={creerReservation} submitLabel="Envoyer la réservation" confirmLabel="Confirmer pour les dates libres">
      <input type="hidden" name="salleId" value={salleId} />
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-[minmax(11rem,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <TextField label="Date" name="date" type="date" isRequired defaultValue={date} />
        <TextField label="Heure de début" name="debut" type="time" isRequired defaultValue={debut ?? "14:00"} />
        <TextField label="Heure de fin" name="fin" type="time" isRequired defaultValue={fin ?? "16:00"} />
      </div>
      <TextArea
        label="Objet de la réservation"
        name="objet"
        isRequired
        rows={2}
        defaultValue={objet}
        description="Entre 5 et 200 caractères."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Effectif attendu"
          name="effectif"
          type="number"
          inputMode="numeric"
          isRequired
          defaultValue={effectif}
          description={`Capacité de la salle : ${capacite} places.`}
        />
        <TextField
          label="Répéter chaque semaine jusqu’au (facultatif)"
          name="jusquau"
          type="date"
          description="20 occurrences au plus. Une occurrence en conflit est refusée seule."
        />
      </div>
    </FormAction>
  );
}
