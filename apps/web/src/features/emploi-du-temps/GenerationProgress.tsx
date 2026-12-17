"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/ui";
import { cancelGenerationAction, refreshDraftAction } from "./actions";

/** Suivi d'une génération : interroge le service toutes les 5 secondes et annonce l'avancement en texte. */
export function GenerationProgress({ draftId, status, startedAt, limitSeconds }: { draftId: string; status: string; startedAt: string | null; limitSeconds: number | null }) {
  const router = useRouter();
  const [message, setMessage] = useState(status === "EN_ATTENTE" ? "En file d’attente au service de calcul." : "Calcul en cours.");
  const [elapsed, setElapsed] = useState(0);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  useEffect(() => {
    const t0 = startedAt ? Date.parse(startedAt) : Date.now();
    const tick = window.setInterval(() => setElapsed(Math.max(0, Math.round((Date.now() - t0) / 1000))), 1000);
    const poll = async () => {
      if (busy.current) return;
      busy.current = true;
      const res = await refreshDraftAction(draftId);
      busy.current = false;
      setMessage(res.message);
      if (res.status && !["EN_ATTENTE", "EN_CALCUL"].includes(res.status)) router.refresh();
    };
    void poll();
    const id = window.setInterval(poll, 5000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(id);
    };
  }, [draftId, startedAt, router]);

  const mm = Math.floor(elapsed / 60);
  const ss = String(elapsed % 60).padStart(2, "0");
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <p className="font-medium">{message}</p>
      <p className="text-fg-muted">
        Temps écoulé : {mm} min {ss} s{limitSeconds ? ` sur une limite de ${Math.round(limitSeconds / 60)} min` : ""}. Vous pouvez quitter cette page : le calcul continue.
      </p>
      <div>
        <Button
          variant="secondary"
          isDisabled={pending}
          onPress={() =>
            start(async () => {
              const res = await cancelGenerationAction(draftId);
              setMessage(res.message);
              router.refresh();
            })
          }
        >
          Annuler la génération
        </Button>
      </div>
    </div>
  );
}
