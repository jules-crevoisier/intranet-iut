"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, Select, TextField, showToast } from "@/ui";
import { reserveForSessionAction } from "./actions";

export interface SeanceChoix {
  id: string;
  label: string;
}

/** Réservation directe, par l'enseignant, de matériel pour l'une de ses séances. */
export function ReserveForSessionButton({ categoryId, familyName, sessions }: { categoryId: string; familyName: string; sessions: SeanceChoix[] }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [seance, setSeance] = useState(sessions[0]?.id ?? "");
  const [quantite, setQuantite] = useState("1");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <>
      <Button variant="primary" onPress={() => setOuvert(true)}>
        Réserver pour ma séance
        <span className="sr-only"> : {familyName}</span>
      </Button>
      <Dialog title={`Réserver : ${familyName}`} description="Les exemplaires sont bloqués pour toute la durée de la séance. Vous les retirez au comptoir." isOpen={ouvert} onOpenChange={setOuvert} size="sm">
        {({ close }) =>
          sessions.length === 0 ? (
            <div className="flex flex-col gap-4">
              <p>Vous n’avez aucune séance à venir dans l’emploi du temps publié.</p>
              <div className="flex justify-end">
                <Button onPress={close}>Fermer</Button>
              </div>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                setErreur(null);
                demarrer(async () => {
                  const r = await reserveForSessionAction({ categoryId, sessionId: seance, quantity: Number(quantite) });
                  if (r.ok) {
                    showToast({ title: `${r.count} exemplaire${r.count > 1 ? "s" : ""} réservé${r.count > 1 ? "s" : ""}`, description: `Pour la séance choisie : « ${familyName} ».`, tone: "success" });
                    close();
                    router.refresh();
                  } else setErreur(r.error);
                });
              }}
            >
              <Select label="Séance" options={sessions} selectedKey={seance} onSelectionChange={(k) => setSeance(String(k))} />
              <TextField label="Nombre d’exemplaires" type="number" value={quantite} onChange={setQuantite} isRequired />
              {erreur ? (
                <p role="alert" className="text-danger-fg">
                  {erreur}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Réserver
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}
