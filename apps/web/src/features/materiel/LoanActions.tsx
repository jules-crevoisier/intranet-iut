"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmDialog, Dialog, DialogTrigger, Select, TextArea, TextField, Checkbox, showToast } from "@/ui";
import { extendLoanAction, sendReturnRemindersAction, cancelLoanAction, handOutLoanAction, refuseLoanAction, reportIncidentAction, returnLoanAction, validateLoanAction } from "./actions";
import { CONDITION_LABELS, INCIDENT_KIND_LABELS } from "./states";

function ErrorLine({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm font-medium text-danger-fg">
      {message}
    </p>
  ) : null;
}

/** Annulation confirmée par une boîte de dialogue (action destructrice). */
export function CancelLoanButton({ loanId, label = "Annuler l’emprunt" }: { loanId: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  return (
    <>
      <Button variant="secondary" onPress={() => setOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title="Annuler cet emprunt ?"
        description="Le matériel sera libéré pour les autres étudiants. Vous pourrez refaire une demande plus tard."
        confirmLabel="Oui, annuler l’emprunt"
        cancelLabel="Non, le garder"
        onConfirm={() =>
          start(async () => {
            const r = await cancelLoanAction(loanId);
            if (r.ok) {
              showToast({ title: "Emprunt annulé", tone: "success" });
              router.refresh();
            } else showToast({ title: "Annulation impossible", description: r.error, tone: "danger" });
          })
        }
      />
    </>
  );
}

export function ValidateLoanButton({ loanId, name }: { loanId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      aria-label={`Valider la demande : ${name}`}
      isDisabled={pending}
      onPress={() =>
        start(async () => {
          const r = await validateLoanAction(loanId);
          if (r.ok) {
            showToast({ title: "Demande validée", description: "L’étudiant est prévenu.", tone: "success" });
            router.refresh();
          } else showToast({ title: "Validation impossible", description: r.error, tone: "danger" });
        })
      }
    >
      Valider
    </Button>
  );
}

export function RefuseLoanButton({ loanId, name }: { loanId: string; name: string }) {
  const router = useRouter();
  const [motif, setMotif] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, start] = useTransition();
  const missing = tried && motif.trim().length < 3;
  return (
    <DialogTrigger>
      <Button variant="secondary" aria-label={`Refuser la demande : ${name}`}>
        Refuser
      </Button>
      <Dialog title="Refuser la demande" description={`Le motif est transmis à l’étudiant. Demande : ${name}.`}>
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              if (motif.trim().length < 3) return;
              start(async () => {
                const r = await refuseLoanAction(loanId, motif);
                if (r.ok) {
                  showToast({ title: "Demande refusée", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            <TextArea
              label="Motif du refus"
              value={motif}
              onChange={setMotif}
              isRequired
              isInvalid={missing}
              errorMessage={missing ? "Le motif du refus est obligatoire." : undefined}
              rows={3}
            />
            <ErrorLine message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" variant="danger" isDisabled={pending}>
                Refuser la demande
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}

export interface CounterItem {
  id: string;
  name: string;
  accessories: string[];
}

/** Remise au comptoir : liste de contrôle des accessoires. */
export function HandOutButton({ loanId, name, items }: { loanId: string; name: string; items: CounterItem[] }) {
  const router = useRouter();
  const [present, setPresent] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.flatMap((i) => i.accessories.map((a) => [`${i.id}|${a}`, true]))),
  );
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <DialogTrigger>
      <Button aria-label={`Remettre le matériel : ${name}`}>Remettre</Button>
      <Dialog title="Remise du matériel" description={`Contrôlez les accessoires avec l’étudiant. ${name}.`} size="lg">
        {({ close }) => (
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              const missing = Object.entries(present)
                .filter(([, v]) => !v)
                .map(([k]) => k.split("|")[1] ?? k);
              start(async () => {
                const r = await handOutLoanAction(loanId, { missingAccessories: missing, comment });
                if (r.ok) {
                  showToast({ title: "Matériel remis", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            {items.map((i) => (
              <fieldset key={i.id} className="flex flex-col gap-2">
                <legend className="font-medium">{i.name}</legend>
                {i.accessories.length === 0 ? <p className="text-sm text-fg-muted">Aucun accessoire déclaré.</p> : null}
                {i.accessories.map((a) => (
                  <Checkbox key={a} isSelected={present[`${i.id}|${a}`]} onChange={(v) => setPresent((p) => ({ ...p, [`${i.id}|${a}`]: v }))}>
                    {a} présent
                  </Checkbox>
                ))}
              </fieldset>
            ))}
            <TextArea label="Commentaire (facultatif)" value={comment} onChange={setComment} rows={2} />
            <ErrorLine message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={pending}>
                Confirmer la remise
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}

interface ReturnState {
  condition: string;
  reserve: boolean;
  comment: string;
  missing: Record<string, boolean>;
}

/** Réception d'un retour : état par élément, réserves (fiche de panne), accessoires manquants. */
export function ReturnButton({ loanId, name, items }: { loanId: string; name: string; items: CounterItem[] }) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, ReturnState>>(() =>
    Object.fromEntries(items.map((i) => [i.id, { condition: "BON", reserve: false, comment: "", missing: {} }])),
  );
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const patch = (id: string, p: Partial<ReturnState>) => setState((s) => ({ ...s, [id]: { ...s[id]!, ...p } }));
  const conditionOptions = Object.entries(CONDITION_LABELS).map(([id, label]) => ({ id, label }));
  return (
    <DialogTrigger>
      <Button aria-label={`Réceptionner le retour : ${name}`}>Réceptionner</Button>
      <Dialog title="Retour du matériel" description={`Indiquez l’état constaté de chaque élément. ${name}.`} size="lg">
        {({ close }) => (
          <form
            className="flex flex-col gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await returnLoanAction(loanId, {
                  comment,
                  returns: items.map((i) => ({
                    itemId: i.id,
                    condition: state[i.id]!.condition,
                    reserve: state[i.id]!.reserve,
                    comment: state[i.id]!.comment,
                    missingAccessories: i.accessories.filter((a) => state[i.id]!.missing[a]),
                  })),
                });
                if (r.ok) {
                  showToast({
                    title: r.incidents > 0 ? "Retour reçu avec réserves" : "Retour reçu",
                    description: r.incidents > 0 ? "Une fiche de panne a été créée, l’exemplaire est retiré des disponibilités." : undefined,
                    tone: r.incidents > 0 ? "warning" : "success",
                  });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            {items.map((i) => (
              <fieldset key={i.id} className="flex flex-col gap-3 rounded-md border border-border p-4">
                <legend className="px-1 font-medium">{i.name}</legend>
                <Select
                  label="État constaté"
                  options={conditionOptions}
                  selectedKey={state[i.id]!.condition}
                  onSelectionChange={(k) => patch(i.id, { condition: String(k) })}
                />
                {i.accessories.map((a) => (
                  <Checkbox key={a} isSelected={!!state[i.id]!.missing[a]} onChange={(v) => patch(i.id, { missing: { ...state[i.id]!.missing, [a]: v } })}>
                    {a} manquant
                  </Checkbox>
                ))}
                <Checkbox isSelected={state[i.id]!.reserve} onChange={(v) => patch(i.id, { reserve: v })}>
                  Recevoir avec réserves (crée une fiche de panne)
                </Checkbox>
                {state[i.id]!.reserve || state[i.id]!.condition === "DEGRADE" || state[i.id]!.condition === "HORS_SERVICE" ? (
                  <TextArea label="Description de la réserve" rows={2} value={state[i.id]!.comment} onChange={(v) => patch(i.id, { comment: v })} />
                ) : null}
              </fieldset>
            ))}
            <TextArea label="Commentaire général (facultatif)" value={comment} onChange={setComment} rows={2} />
            <ErrorLine message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={pending}>
                Confirmer le retour
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}

/** Signalement d'un problème sur un exemplaire (étudiant sur son emprunt, enseignant, gestionnaire). */
export function ReportIncidentButton({
  itemId,
  itemName,
  loanId,
  label = "Signaler un problème",
  variant = "secondary",
}: {
  itemId: string;
  itemName: string;
  loanId?: string;
  label?: string;
  variant?: "secondary" | "ghost";
}) {
  const router = useRouter();
  const [kind, setKind] = useState("PANNE");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, start] = useTransition();
  const tooShort = tried && description.trim().length < 3;
  return (
    <DialogTrigger>
      <Button variant={variant} aria-label={`${label} : ${itemName}`}>
        {label}
      </Button>
      <Dialog title="Signaler un problème" description={itemName}>
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              if (description.trim().length < 3) return;
              start(async () => {
                const r = await reportIncidentAction({ itemId, loanId, kind, description });
                if (r.ok) {
                  showToast({ title: "Problème signalé", description: "Le gestionnaire est prévenu.", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            <Select label="Type de problème" options={Object.entries(INCIDENT_KIND_LABELS).map(([id, l]) => ({ id, label: l }))} selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} />
            <TextArea label="Description" value={description} onChange={setDescription} rows={3} isRequired isInvalid={tooShort} errorMessage={tooShort ? "Décrivez le problème en quelques mots." : undefined} />
            <ErrorLine message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={pending}>
                Envoyer le signalement
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}


/** Prolongation par l'emprunteur : nouveau jour et nouvelle heure de retour (heure de Paris). */
export function ExtendLoanButton({ loanId, currentEnd }: { loanId: string; currentEnd: string }) {
  const router = useRouter();
  const [jour, setJour] = useState("");
  const [heure, setHeure] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <DialogTrigger>
      <Button variant="secondary">Prolonger l’emprunt</Button>
      <Dialog title="Prolonger l’emprunt" description={`Retour prévu actuellement : ${currentEnd}. Indiquez le nouveau retour ; il est accordé si le matériel reste libre.`} size="sm">
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              start(async () => {
                const r = await extendLoanAction(loanId, jour, heure);
                if (r.ok) {
                  showToast({ title: "Emprunt prolongé", description: "Le gestionnaire est prévenu.", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nouveau jour de retour" type="date" value={jour} onChange={setJour} isRequired />
              <TextField label="Heure de retour" type="time" value={heure} onChange={setHeure} isRequired />
            </div>
            <ErrorLine message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={pending}>
                Prolonger
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}

/** Rappels de retrait, de retour et de retard aux emprunteurs concernés. */
export function SendRemindersButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      isDisabled={pending}
      onPress={() =>
        start(async () => {
          const r = await sendReturnRemindersAction();
          if (r.ok) {
            showToast({ title: r.sent === 0 ? "Aucun rappel à envoyer" : `${r.sent} rappel${r.sent > 1 ? "s" : ""} envoyé${r.sent > 1 ? "s" : ""}`, description: r.sent === 0 ? "Les emprunteurs concernés ont déjà été prévenus." : undefined, tone: "success" });
            router.refresh();
          } else showToast({ title: "Envoi impossible", description: r.error, tone: "danger" });
        })
      }
    >
      Envoyer les rappels
    </Button>
  );
}
