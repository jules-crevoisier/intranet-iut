"use client";

import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Button, Checkbox, ConfirmDialog, Select, TextArea, TextField, showToast } from "@/ui";
import type { ResultatAction } from "./actions";
import { affecterSurveillant, ajouterSalleExamen, convoquer, emarger, genererTables, retirerSalleExamen, retirerSurveillant, saisirIncident } from "./actions-examens";
import { TYPES_INCIDENT } from "./examen-salle";
import { FormMessage } from "./form-message";
import { useFormulaire } from "./soumettre";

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

export function AjouterSalleForm({ evaluationId, salles }: { evaluationId: string; salles: { id: string; label: string }[] }) {
  const [etat, action, enCours] = useActionState(ajouterSalleExamen, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        f(e);
        setTimeout(() => router.refresh(), 600);
      }}
      className="flex max-w-2xl flex-col gap-4"
    >
      <input type="hidden" name="evaluationId" value={evaluationId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Select label="Salle" name="roomId" options={salles} isRequired isInvalid={!!etat?.erreurs?.roomId} errorMessage={etat?.erreurs?.roomId} className="sm:col-span-3" />
        <TextField label="Heure de début" name="heure" type="time" isRequired isInvalid={!!etat?.erreurs?.heure} errorMessage={etat?.erreurs?.heure} />
        <TextField label="Durée (minutes)" name="duree" type="number" defaultValue="90" isRequired isInvalid={!!etat?.erreurs?.duree} errorMessage={etat?.erreurs?.duree} />
      </div>
      <Checkbox name="alterne" description="Une table sur deux : la salle accueille la moitié de sa capacité.">
        Placement alterné
      </Checkbox>
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours || salles.length === 0}>
          Ajouter la salle
        </Button>
      </div>
    </form>
  );
}

export function RetirerSalle({ planId, nom }: { planId: string; nom: string }) {
  const [ouvert, setOuvert] = useState(false);
  const { enCours, lancer } = useAction();
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)} isDisabled={enCours}>
        Retirer<span className="sr-only"> la salle {nom}</span>
      </Button>
      <ConfirmDialog
        title={`Retirer la salle ${nom} ?`}
        description="Les tables et les surveillants de cette salle sont supprimés ; il faudra refaire le plan de salle."
        confirmLabel="Retirer la salle"
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() => lancer(() => retirerSalleExamen(planId))}
      />
    </>
  );
}

export function GenererTables({ evaluationId, refait }: { evaluationId: string; refait: boolean }) {
  const { enCours, lancer } = useAction();
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button onPress={() => (refait ? setOuvert(true) : lancer(() => genererTables(evaluationId)))} isDisabled={enCours}>
        {refait ? "Refaire le plan de salle" : "Générer le plan de salle"}
      </Button>
      <ConfirmDialog
        title="Refaire le plan de salle ?"
        description="Les numéros de table actuels sont remplacés. Les convocations déjà envoyées ne le sont pas : pensez à convoquer de nouveau."
        confirmLabel="Refaire le plan"
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() => lancer(() => genererTables(evaluationId))}
      />
    </>
  );
}

export function Convoquer({ evaluationId, dejaFait }: { evaluationId: string; dejaFait: boolean }) {
  const { enCours, lancer } = useAction();
  return (
    <Button variant={dejaFait ? "secondary" : "primary"} onPress={() => lancer(() => convoquer(evaluationId))} isDisabled={enCours}>
      {dejaFait ? "Convoquer de nouveau" : "Envoyer les convocations"}
    </Button>
  );
}

export function SurveillantForm({ planId, enseignants }: { planId: string; enseignants: { id: string; label: string }[] }) {
  const [etat, action, enCours] = useActionState(affecterSurveillant, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        f(e);
        setTimeout(() => router.refresh(), 600);
      }}
      className="flex max-w-xl flex-col gap-3"
    >
      <input type="hidden" name="planId" value={planId} />
      <Select label="Ajouter un surveillant" name="userId" options={enseignants} isInvalid={!!etat?.erreurs?.userId} errorMessage={etat?.erreurs?.userId} />
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" variant="secondary" isDisabled={enCours}>
          Affecter
        </Button>
      </div>
    </form>
  );
}

export function RetirerSurveillant({ planId, userId, nom }: { planId: string; userId: string; nom: string }) {
  const { enCours, lancer } = useAction();
  return (
    <Button variant="ghost" onPress={() => lancer(() => retirerSurveillant(planId, userId))} isDisabled={enCours}>
      Retirer<span className="sr-only"> {nom}</span>
    </Button>
  );
}

export function EmargerBouton({ seatId, nom, signe }: { seatId: string; nom: string; signe: boolean }) {
  const { enCours, lancer } = useAction();
  return (
    <Button variant={signe ? "secondary" : "primary"} onPress={() => lancer(() => emarger(seatId, !signe))} isDisabled={enCours}>
      {signe ? "Annuler" : "Émarger"}
      <span className="sr-only"> pour {nom}</span>
    </Button>
  );
}

export function IncidentForm({ planId, etudiants }: { planId: string; etudiants: { id: string; label: string }[] }) {
  const [etat, action, enCours] = useActionState(saisirIncident, null as ResultatAction | null);
  const f = useFormulaire(action, etat?.ok);
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        f(e);
        setTimeout(() => router.refresh(), 600);
      }}
      className="flex max-w-xl flex-col gap-4"
    >
      <input type="hidden" name="planId" value={planId} />
      <Select label="Type d’incident" name="kind" options={TYPES_INCIDENT.map((t) => ({ id: t.id, label: t.label }))} isRequired isInvalid={!!etat?.erreurs?.kind} errorMessage={etat?.erreurs?.kind} />
      <Select label="Étudiant concerné (facultatif)" name="studentId" options={[{ id: "aucun", label: "Aucun étudiant en particulier" }, ...etudiants]} />
      <TextArea label="Description" name="description" rows={4} isRequired isInvalid={!!etat?.erreurs?.description} errorMessage={etat?.erreurs?.description} description="Faits observés, heure, décision prise. Sans jugement." />
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours}>
          Inscrire au procès-verbal
        </Button>
      </div>
    </form>
  );
}

export function ImprimerBouton() {
  return (
    <Button variant="secondary" onPress={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      Imprimer
    </Button>
  );
}
