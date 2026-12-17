"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Button, Checkbox, ConfirmDialog, Dialog, TextArea, TextField, showToast } from "@/ui";
import type { ResultatAction } from "./actions";
import { calculerNotesSae, creerEquipe, definirGrille, deposerRendu, noterEquipe, supprimerEquipe } from "./actions-sae";
import { FormMessage } from "./form-message";
import { soumettre, useFormulaire } from "./soumettre";

export function GrilleForm({ evaluationId, texte, verrouillee }: { evaluationId: string; texte: string; verrouillee: boolean }) {
  const [etat, action, enCours] = useActionState(definirGrille, null as ResultatAction | null);
  const f = useFormulaire(action, false);
  return (
    <form onSubmit={f} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="evaluationId" value={evaluationId} />
      <TextArea
        label="Critères et points"
        name="grille"
        rows={6}
        defaultValue={texte}
        isDisabled={verrouillee}
        description="Une ligne par critère : « Libellé = points ». La note de l’équipe est la somme des points ramenée au barème de l’évaluation."
        isInvalid={!!etat?.erreurs?.grille}
        errorMessage={etat?.erreurs?.grille}
      />
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours || verrouillee}>
          Enregistrer la grille
        </Button>
      </div>
    </form>
  );
}

export function EquipeForm({ evaluationId, libres, concernes }: { evaluationId: string; libres: { id: string; label: string }[]; concernes: number }) {
  const [etat, action, enCours] = useActionState(creerEquipe, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  if (concernes === 0) return <p className="text-fg-muted">Aucun étudiant n’est inscrit à ce parcours pour l’année de cette évaluation : il n’y a personne à mettre en équipe.</p>;
  if (libres.length === 0) return <p className="text-fg-muted">Tous les étudiants concernés sont déjà dans une équipe.</p>;
  return (
    <form onSubmit={f} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="evaluationId" value={evaluationId} />
      <TextField label="Nom de l’équipe" name="nom" isRequired isInvalid={!!etat?.erreurs?.nom} errorMessage={etat?.erreurs?.nom} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Étudiants de l’équipe</legend>
        <div className="grid max-h-64 gap-1 overflow-auto sm:grid-cols-2">
          {libres.map((l) => (
            <Checkbox key={l.id} name="membres" value={l.id}>
              {l.label}
            </Checkbox>
          ))}
        </div>
        {etat?.erreurs?.membres ? <p className="text-danger-fg">{etat.erreurs.membres}</p> : null}
      </fieldset>
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours}>
          Créer l’équipe
        </Button>
      </div>
    </form>
  );
}

export function NotationEquipe(props: {
  equipeId: string;
  nom: string;
  verrouillee: boolean;
  criteres: { id: string; label: string; max: number; valeur: string }[];
  membres: { id: string; nom: string; modulation: string }[];
}) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(noterEquipe, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)} isDisabled={props.criteres.length === 0}>
        {props.verrouillee ? "Voir la notation" : "Noter"}
        <span className="sr-only"> de l’équipe {props.nom}</span>
      </Button>
      <Dialog title={`Évaluation de l’équipe ${props.nom}`} isOpen={ouvert} onOpenChange={setOuvert} size="md">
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
              <input type="hidden" name="equipeId" value={props.equipeId} />
              <div className="flex flex-col gap-3">
                {props.criteres.map((c) => (
                  <TextField key={c.id} label={`${c.label} (sur ${c.max})`} name={`points_${c.id}`} inputMode="decimal" defaultValue={c.valeur} isDisabled={props.verrouillee} isInvalid={!!e[`points_${c.id}`]} errorMessage={e[`points_${c.id}`]} />
                ))}
              </div>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-1 font-medium">Modulation individuelle (de -5 à +5 points)</legend>
                {props.membres.map((m) => (
                  <TextField key={m.id} label={m.nom} name={`modulation_${m.id}`} inputMode="decimal" defaultValue={m.modulation} isDisabled={props.verrouillee} isInvalid={!!e[`modulation_${m.id}`]} errorMessage={e[`modulation_${m.id}`]} />
                ))}
              </fieldset>
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Fermer
                </Button>
                {props.verrouillee ? null : (
                  <Button type="submit" isDisabled={enCours}>
                    Enregistrer
                  </Button>
                )}
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}

function useAction() {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const lancer = (fn: () => Promise<ResultatAction>) =>
    demarrer(async () => {
      const r = await fn();
      showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
      router.refresh();
    });
  return { enCours, lancer };
}

export function CalculerNotes({ evaluationId, verrouillee }: { evaluationId: string; verrouillee: boolean }) {
  const { enCours, lancer } = useAction();
  return (
    <Button onPress={() => lancer(() => calculerNotesSae(evaluationId))} isDisabled={enCours || verrouillee}>
      Calculer les notes individuelles
    </Button>
  );
}

export function SupprimerEquipe({ equipeId, nom, verrouillee }: { equipeId: string; nom: string; verrouillee: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const { enCours, lancer } = useAction();
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)} isDisabled={enCours || verrouillee}>
        Supprimer<span className="sr-only"> l’équipe {nom}</span>
      </Button>
      <ConfirmDialog
        title={`Supprimer l’équipe ${nom} ?`}
        description="Les points saisis pour cette équipe sont perdus. Les notes déjà écrites dans le carnet ne changent pas."
        confirmLabel="Supprimer l’équipe"
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() => lancer(() => supprimerEquipe(equipeId))}
      />
    </>
  );
}

export function RenduForm({ equipeId, rendu }: { equipeId: string; rendu: boolean }) {
  const [etat, action, enCours] = useActionState(deposerRendu, null as ResultatAction | null);
  const f = useFormulaire(action, false);
  return (
    <form onSubmit={f} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="equipeId" value={equipeId} />
      <TextField label="Lien ou précision sur votre rendu (facultatif)" name="note" />
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours}>
          {rendu ? "Déposer à nouveau le rendu" : "Déposer le rendu de l’équipe"}
        </Button>
      </div>
    </form>
  );
}
