"use client";

import { Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, Dialog, Select, TextField } from "@/ui";
import { creerEvaluation, type ResultatAction } from "./actions";
import { soumettre } from "./soumettre";
import { FormMessage } from "./form-message";
import { LIBELLE_EVALUATION } from "./libelles";

export function CreerEvaluationForm({ matieres }: { matieres: { id: string; label: string }[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(creerEvaluation, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button onPress={() => setOuvert(true)} isDisabled={matieres.length === 0}>
        <Plus aria-hidden />
        Nouvelle évaluation
      </Button>
      <Dialog title="Nouvelle évaluation" description="Le coefficient est le poids de l’évaluation dans la matière." isOpen={ouvert} onOpenChange={setOuvert}>
        {({ close }) =>
          etat?.ok ? (
            <div className="flex flex-col gap-4">
              <FormMessage etat={etat} />
              <div className="flex justify-end">
                <Button onPress={close}>Fermer</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={soumettre(action)} className="flex flex-col gap-4">
              <Select label="Matière" name="courseId" isRequired options={matieres} placeholder="Choisir une matière" isInvalid={!!e.courseId} errorMessage={e.courseId} />
              <TextField label="Intitulé" name="titre" isRequired isInvalid={!!e.titre} errorMessage={e.titre} />
              <Select
                label="Forme"
                name="kind"
                isRequired
                options={Object.entries(LIBELLE_EVALUATION).map(([id, label]) => ({ id, label }))}
                placeholder="Choisir une forme"
                isInvalid={!!e.kind}
                errorMessage={e.kind}
              />
              <TextField label="Date" name="date" type="date" isInvalid={!!e.date} errorMessage={e.date} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Barème" name="bareme" defaultValue="20" inputMode="decimal" isInvalid={!!e.bareme} errorMessage={e.bareme} />
                <TextField label="Coefficient dans la matière" name="poids" defaultValue="1" inputMode="decimal" isInvalid={!!e.poids} errorMessage={e.poids} />
              </div>
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Créer l’évaluation
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}
