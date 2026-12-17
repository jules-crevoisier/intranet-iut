"use client";

import { useActionState, useState } from "react";
import { Button, Dialog, Select, TextField } from "@/ui";
import type { ResultatAction } from "./actions";
import { declarerStage, mettreAJourStage } from "./actions-stages";
import { FormMessage } from "./form-message";
import { soumettre, useFormulaire } from "./soumettre";

export const LIBELLES_STAGE: Record<string, string> = {
  RECHERCHE: "Recherche en cours",
  CONVENTION_SIGNEE: "Convention signée",
  EN_COURS: "Stage en cours",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
};

export function DeclarationStage() {
  const [etat, action, enCours] = useActionState(declarerStage, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  const e = etat?.erreurs ?? {};
  return (
    <form onSubmit={f} className="flex max-w-xl flex-col gap-4">
      <TextField label="Entreprise" name="entreprise" isRequired isInvalid={!!e.entreprise} errorMessage={e.entreprise} />
      <TextField label="Sujet du stage" name="sujet" isRequired isInvalid={!!e.sujet} errorMessage={e.sujet} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Début prévu" name="debut" type="date" isInvalid={!!e.debut} errorMessage={e.debut} />
        <TextField label="Fin prévue" name="fin" type="date" isInvalid={!!e.fin} errorMessage={e.fin} />
      </div>
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours}>
          Déclarer mon stage
        </Button>
      </div>
    </form>
  );
}

export function SuiviStage({ id, entreprise, statut, tuteur, tuteurs }: { id: string; entreprise: string; statut: string; tuteur: string | null; tuteurs: { id: string; label: string }[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(mettreAJourStage, null as ResultatAction | null);
  const [s, setS] = useState(statut);
  const [t, setT] = useState(tuteur ?? "");
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)}>
        Mettre à jour
      </Button>
      <Dialog title={`Stage chez ${entreprise}`} isOpen={ouvert} onOpenChange={setOuvert} size="sm">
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
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="statut" value={s} />
              <input type="hidden" name="tuteur" value={t} />
              <Select label="État du dossier" options={Object.entries(LIBELLES_STAGE).map(([k, v]) => ({ id: k, label: v }))} selectedKey={s} onSelectionChange={(k) => setS(String(k))} />
              <Select label="Tuteur pédagogique" options={[{ id: "", label: "Aucun pour l’instant" }, ...tuteurs]} selectedKey={t} onSelectionChange={(k) => setT(String(k))} />
              <FormMessage etat={etat} />
              <div className="flex justify-end gap-2">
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
    </>
  );
}
