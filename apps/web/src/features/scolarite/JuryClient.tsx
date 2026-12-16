"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Button, ConfirmDialog, DatePicker, Dialog, Select, TextArea } from "@/ui";
import {
  enregistrerDecisionJury,
  publierJury,
  recalculerSemestre,
  verrouillerJury,
  type ResultatAction,
} from "./actions";
import { FormMessage } from "./form-message";

export function SemestreSelect({ options, courant, chemin }: { options: { id: string; label: string }[]; courant: string; chemin: string }) {
  const router = useRouter();
  return (
    <div className="max-w-md">
      <Select
        label="Semestre"
        options={options}
        selectedKey={courant}
        onSelectionChange={(k) => router.push(`${chemin}?s=${encodeURIComponent(String(k))}`)}
      />
    </div>
  );
}

export function JuryActions({
  periodId,
  programId,
  verrouille,
  publie,
  peutAgir,
  lectureSeule,
}: {
  periodId: string;
  programId: string;
  verrouille: boolean;
  publie: boolean;
  peutAgir: boolean;
  lectureSeule: boolean;
}) {
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [verrou, setVerrou] = useState(false);
  const [pub, setPub] = useState(false);
  const [enCours, demarrer] = useTransition();
  const lance = (f: () => Promise<ResultatAction>) => demarrer(async () => setRetour(await f()));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" isDisabled={!peutAgir || enCours || lectureSeule} onPress={() => lance(() => recalculerSemestre(periodId, programId))}>
          Recalculer et enregistrer les moyennes
        </Button>
        <Button variant="secondary" isDisabled={!peutAgir || verrouille || lectureSeule} onPress={() => setVerrou(true)}>
          Verrouiller le procès-verbal
        </Button>
        <Button isDisabled={!peutAgir || !verrouille || publie || lectureSeule} onPress={() => setPub(true)}>
          Publier les résultats aux étudiants
        </Button>
      </div>
      <FormMessage etat={retour} />
      <ConfirmDialog
        title="Verrouiller le procès-verbal ?"
        description="Après verrouillage, seul le président du jury peut corriger une décision, avec un motif journalisé."
        confirmLabel="Verrouiller"
        destructive={false}
        isOpen={verrou}
        onOpenChange={setVerrou}
        onConfirm={() => lance(() => verrouillerJury(periodId, programId))}
      />
      {pub ? <PublicationJury periodId={periodId} programId={programId} isOpen onOpenChange={setPub} /> : null}
    </div>
  );
}

function PublicationJury({ periodId, programId, isOpen, onOpenChange }: { periodId: string; programId: string; isOpen: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [etat, action, enCours] = useActionState(publierJury, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <Dialog
      title="Publier les résultats"
      description="Les étudiants ayant une décision la voient dans Mon semestre. Laissez la date vide pour publier tout de suite (ils sont alors prévenus), ou programmez la publication."
      isOpen={isOpen}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o && etat?.ok) router.refresh();
      }}
    >
      {({ close }) =>
        etat?.ok ? (
          <div className="flex flex-col gap-4">
            <FormMessage etat={etat} />
            <div className="flex justify-end">
              <Button onPress={close}>Fermer</Button>
            </div>
          </div>
        ) : (
          <form action={action} className="flex flex-col gap-4">
            <input type="hidden" name="periodId" value={periodId} />
            <input type="hidden" name="programId" value={programId} />
            <DatePicker name="quand" label="Publication programmée (facultatif)" granularity="minute" hourCycle={24} description="Heure de Paris." isInvalid={!!e.quand} errorMessage={e.quand} />
            <FormMessage etat={etat} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={enCours}>
                Publier
              </Button>
            </div>
          </form>
        )
      }
    </Dialog>
  );
}

export function DecisionJury({
  periodId,
  programId,
  studentId,
  etudiant,
  codes,
  propose,
  actuelle,
  verrouille,
  peutDecider,
}: {
  periodId: string;
  programId: string;
  studentId: string;
  etudiant: string;
  codes: { id: string; label: string }[];
  propose: string | null;
  actuelle: string | null;
  verrouille: boolean;
  peutDecider: boolean;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [code, setCode] = useState<string>(actuelle ?? propose ?? "");
  const [etat, action, enCours] = useActionState(enregistrerDecisionJury, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)} isDisabled={!peutDecider}>
        {actuelle ? "Modifier" : "Décider"}
        <span className="sr-only"> la décision pour {etudiant}</span>
      </Button>
      <Dialog
        title={`Décision pour ${etudiant}`}
        description={`Proposition automatique : ${propose ?? "aucune (calcul incomplet)"}. ${verrouille ? "Le procès-verbal est verrouillé : seul le président peut corriger, avec un motif." : "Un motif est obligatoire si la décision s’écarte de la proposition."}`}
        isOpen={ouvert}
        onOpenChange={(o) => {
          setOuvert(o);
          if (!o && etat?.ok) router.refresh();
        }}
      >
        {({ close }) =>
          etat?.ok ? (
            <div className="flex flex-col gap-4">
              <FormMessage etat={etat} />
              <div className="flex justify-end">
                <Button onPress={close}>Fermer</Button>
              </div>
            </div>
          ) : (
            <form action={action} className="flex flex-col gap-4">
              <input type="hidden" name="periodId" value={periodId} />
              <input type="hidden" name="programId" value={programId} />
              <input type="hidden" name="studentId" value={studentId} />
              <input type="hidden" name="code" value={code} />
              <Select label="Décision" options={codes} selectedKey={code || null} onSelectionChange={(k) => setCode(String(k))} placeholder="Choisir une décision" isInvalid={!!e.code} errorMessage={e.code} />
              <TextArea name="motif" label="Motif" rows={3} isInvalid={!!e.motif} errorMessage={e.motif} />
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours || !code}>
                  Enregistrer la décision
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}

export function RecalculerBouton({ periodId, programId, actif }: { periodId: string; programId: string; actif: boolean }) {
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button variant="secondary" isDisabled={!actif || enCours} onPress={() => demarrer(async () => setRetour(await recalculerSemestre(periodId, programId)))}>
          Recalculer et enregistrer les moyennes
        </Button>
      </div>
      <FormMessage etat={retour} />
    </div>
  );
}
