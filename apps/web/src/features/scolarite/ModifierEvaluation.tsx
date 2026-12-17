"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Button, ConfirmDialog, Dialog, Select, TextField, showToast } from "@/ui";
import { modifierEvaluation, supprimerEvaluation, type ResultatAction } from "./actions";
import { FormMessage } from "./form-message";
import { LIBELLE_EVALUATION } from "./libelles";
import { soumettre } from "./soumettre";

export interface EvaluationModifiable {
  id: string;
  titre: string;
  kind: string;
  /** AAAA-MM-JJ ou vide. */
  date: string;
  bareme: number;
  poids: number;
  notes: number;
  publiee: boolean;
}

/** Boutons « Modifier » et « Supprimer » d'une ligne d'évaluation. */
export function ModifierEvaluation({ e }: { e: EvaluationModifiable }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [etat, action, enCours] = useActionState(modifierEvaluation, null as ResultatAction | null);
  const [suppression, lancer] = useTransition();
  const err = etat?.erreurs ?? {};
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onPress={() => setOuvert(true)} aria-label={`Modifier l’évaluation ${e.titre}`}>
        <Pencil aria-hidden />
        Modifier
      </Button>
      <Dialog title="Modifier l’évaluation" description={e.notes > 0 ? "Des notes sont saisies : le barème ne peut plus changer." : "Le coefficient est le poids de l’évaluation dans la matière."} isOpen={ouvert} onOpenChange={setOuvert}>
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
              <input type="hidden" name="id" value={e.id} />
              <TextField label="Intitulé" name="titre" isRequired defaultValue={e.titre} isInvalid={!!err.titre} errorMessage={err.titre} />
              <Select label="Forme" name="kind" isRequired defaultSelectedKey={e.kind} options={Object.entries(LIBELLE_EVALUATION).map(([id, label]) => ({ id, label }))} isInvalid={!!err.kind} errorMessage={err.kind} />
              <TextField label="Date" name="date" type="date" defaultValue={e.date} isInvalid={!!err.date} errorMessage={err.date} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Barème" name="bareme" defaultValue={String(e.bareme)} inputMode="decimal" isDisabled={e.notes > 0} isInvalid={!!err.bareme} errorMessage={err.bareme} />
                <TextField label="Coefficient dans la matière" name="poids" defaultValue={String(e.poids)} inputMode="decimal" isInvalid={!!err.poids} errorMessage={err.poids} />
              </div>
              {e.notes > 0 ? <input type="hidden" name="bareme" value={String(e.bareme)} /> : null}
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Enregistrer
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
      {e.notes === 0 && !e.publiee ? (
        <>
          <Button variant="secondary" isDisabled={suppression} onPress={() => setConfirmer(true)} aria-label={`Supprimer l’évaluation ${e.titre}`}>
            Supprimer
          </Button>
          <ConfirmDialog
            isOpen={confirmer}
            onOpenChange={setConfirmer}
            title={`Supprimer « ${e.titre} » ?`}
            description="L’évaluation disparaît de la matière. Aucune note n’est saisie."
            confirmLabel="Supprimer l’évaluation"
            destructive
            onConfirm={() =>
              lancer(async () => {
                const r = await supprimerEvaluation(e.id);
                showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
                if (r.ok) router.refresh();
              })
            }
          />
        </>
      ) : null}
    </div>
  );
}
