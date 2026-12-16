"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, RefreshCcw, RotateCcw, Rocket, Trash2 } from "lucide-react";
import { Button, Checkbox, ConfirmDialog, Dialog, showToast } from "@/ui";
import { publishDraftAction, rejectDraftAction, replayDraftAction, validateFirstPublicationAction, verifyDraftAction, type ActionResult } from "./actions";

export interface DraftActionsProps {
  draftId: string;
  status: string;
  canPublish: boolean;
  canReplay: boolean;
  /** Responsable de l'emploi du temps (ou administrateur) : agit sur le brouillon. */
  isManager: boolean;
  /** Chef de département : valide la première publication. */
  isChief: boolean;
  firstPublication: boolean;
  summary: string;
}

/** Actions sur un brouillon : vérifier, rejouer, rejeter, publier (avec confirmation et attestation). */
export function DraftActions({ draftId, status, canPublish, canReplay, isManager, isChief, firstPublication, summary }: DraftActionsProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<ActionResult | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [ack, setAck] = useState(false);

  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      setMessage(res);
      showToast({ title: res.ok ? "Fait" : "Action impossible", description: res.message, tone: res.ok ? "success" : "danger" }, 9000);
      if (res.ok) after?.();
      router.refresh();
    });

  const editable = ["CALCULE", "VERIFIE"].includes(status);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {isManager && (editable || status === "PUBLIE") ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => run(() => verifyDraftAction(draftId))}>
            <RefreshCcw aria-hidden /> Relancer la vérification
          </Button>
        ) : null}
        {isManager && canReplay ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => run(() => replayDraftAction(draftId))}>
            <RotateCcw aria-hidden /> Rejouer à l’identique
          </Button>
        ) : null}
        {isChief && editable && firstPublication ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => run(() => validateFirstPublicationAction(draftId))}>
            <CircleCheck aria-hidden /> Valider la première publication
          </Button>
        ) : null}
        {isManager && editable ? (
          <Button isDisabled={pending || !canPublish} onPress={() => setPublishOpen(true)}>
            <Rocket aria-hidden /> Publier
          </Button>
        ) : null}
        {isManager && ["CALCULE", "VERIFIE", "ECHEC"].includes(status) ? (
          <Button variant="ghost" isDisabled={pending} onPress={() => setRejectOpen(true)}>
            <Trash2 aria-hidden /> Rejeter le brouillon
          </Button>
        ) : null}
      </div>
      {isManager && editable && !canPublish ? <p className="text-fg-muted">La publication est bloquée : le rapport montre une règle dure violée, une vérification manquante ou périmée.</p> : null}
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "" : "font-medium text-danger-fg"}>
          {message.message}
        </p>
      ) : null}

      <ConfirmDialog
        isOpen={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Rejeter ce brouillon ?"
        description="Le brouillon est archivé : il ne pourra plus être publié, mais reste consultable et comparable. L’emploi du temps publié n’est pas modifié."
        confirmLabel="Rejeter le brouillon"
        onConfirm={() => run(() => rejectDraftAction(draftId))}
      />

      <Dialog isOpen={publishOpen} onOpenChange={setPublishOpen} title="Publier cet emploi du temps ?" description={summary} isDismissable={false} role="alertdialog" size="md">
        {({ close }) => (
          <div className="flex flex-col gap-4">
            <p>
              Les séances deviennent visibles des étudiants et des enseignants, qui sont notifiés. Le planning publié précédent de ce semestre est archivé.
              {firstPublication ? " Première publication du semestre : la validation du chef de département est requise." : ""}
            </p>
            <Checkbox isSelected={ack} onChange={setAck}>
              J’atteste avoir lu le rapport de vérification.
            </Checkbox>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" autoFocus onPress={close}>
                Annuler
              </Button>
              <Button
                isDisabled={!ack || pending}
                onPress={() => {
                  close();
                  run(() => publishDraftAction(draftId, ack));
                }}
              >
                Publier maintenant
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
