"use client";

import { useActionState, useState } from "react";
import { Button, DatePicker, Dialog, Select, TextArea } from "@/ui";
import { demanderRattrapage, planifierRattrapage, repondreRattrapage, type ResultatAction } from "./actions";
import { soumettre, useFormulaire } from "./soumettre";
import { FormMessage } from "./form-message";

export function DemandeRattrapage({ evaluations }: { evaluations: { id: string; label: string }[] }) {
  const [etat, action, enCours] = useActionState(demanderRattrapage, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  const e = etat?.erreurs ?? {};
  if (evaluations.length === 0)
    return <p className="text-fg-muted">Aucune évaluation manquée ne peut donner lieu à une demande pour l’instant.</p>;
  return (
    <form onSubmit={f} className="flex max-w-xl flex-col gap-4">
      <Select label="Évaluation manquée" name="evaluationId" isRequired options={evaluations} placeholder="Choisir une évaluation" isInvalid={!!e.evaluationId} errorMessage={e.evaluationId} />
      <TextArea label="Message à l’enseignant" name="motif" rows={3} description="Facultatif. Ne détaillez pas votre état de santé." isInvalid={!!e.motif} errorMessage={e.motif} />
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours}>
          Envoyer la demande
        </Button>
      </div>
    </form>
  );
}

export function ReponseRattrapage({ evaluationId, studentId, etudiant }: { evaluationId: string; studentId: string; etudiant: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [decision, setDecision] = useState("ACCEPTE");
  const [etat, action, enCours] = useActionState(repondreRattrapage, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)}>
        Répondre
      </Button>
      <Dialog title={`Demande de ${etudiant}`} isOpen={ouvert} onOpenChange={setOuvert} size="sm">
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
              <input type="hidden" name="evaluationId" value={evaluationId} />
              <input type="hidden" name="studentId" value={studentId} />
              <input type="hidden" name="decision" value={decision} />
              <p className="rounded-md bg-surface-muted p-3">
                Destinataire : <strong>{etudiant}</strong>. Votre réponse lui sera envoyée dans ses notifications.
              </p>
              <Select
                label="Décision"
                options={[
                  { id: "ACCEPTE", label: "Accepter le rattrapage" },
                  { id: "REFUSE", label: "Refuser" },
                ]}
                selectedKey={decision}
                onSelectionChange={(k) => setDecision(String(k))}
              />
              <TextArea name="reponse" label={decision === "REFUSE" ? "Motif du refus" : "Message (facultatif)"} rows={3} isRequired={decision === "REFUSE"} isInvalid={!!e.reponse} errorMessage={e.reponse} />
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Envoyer la réponse
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}

/** Le secrétariat fixe la date de passation d'un rattrapage accepté. */
export function PlanificationRattrapage({ makeUpId, etudiant, deja }: { makeUpId: string; etudiant: string; deja: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(planifierRattrapage, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)}>
        {deja ? "Changer la date" : "Fixer la date"}
        <span className="sr-only"> de passation pour {etudiant}</span>
      </Button>
      <Dialog title={`Date de passation pour ${etudiant}`} description="Heure de Paris. L’étudiant est prévenu." isOpen={ouvert} onOpenChange={setOuvert} size="sm">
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
              <input type="hidden" name="makeUpId" value={makeUpId} />
              <DatePicker name="quand" label="Date et heure de passation" granularity="minute" hourCycle={24} isRequired isInvalid={!!e.quand} errorMessage={e.quand} />
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Enregistrer la date
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}
