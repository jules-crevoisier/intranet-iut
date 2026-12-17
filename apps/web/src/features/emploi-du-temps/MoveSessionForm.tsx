"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Select, StatusIcon, TextArea, TextField } from "@/ui";
import { checkMoveAction, moveSessionAction, type ActionResult, type MoveInput } from "./actions";
import { formatClock } from "./dates";
import type { SessionView } from "./types";

export interface RoomChoice {
  id: string;
  name: string;
  capacity: number;
}

const NO_ROOM = "__aucune__";

/**
 * Commande textuelle « Déplacer vers… » : jour, heure, salle. Le contrôle des règles se relance à chaque
 * changement et son résultat est annoncé dans une région aria-live (aucun glisser-déposer requis).
 */
export function MoveSessionForm({ session, rooms, published, onDone }: { session: SessionView; rooms: RoomChoice[]; published: boolean; onDone: () => void }) {
  const router = useRouter();
  const [date, setDate] = useState(session.ymd);
  const [time, setTime] = useState(formatClock(session.startMinute));
  const [roomId, setRoomId] = useState(session.room?.id ?? NO_ROOM);
  const [reason, setReason] = useState("");
  const [derogation, setDerogation] = useState("");
  const [check, setCheck] = useState<ActionResult | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [checking, startCheck] = useTransition();
  const [saving, startSave] = useTransition();
  const seq = useRef(0);

  const input = (): MoveInput => ({
    sessionId: session.id,
    date,
    time,
    roomId: roomId === NO_ROOM ? "" : roomId,
    version: session.version,
    reason,
    derogationReason: derogation,
  });

  // Contrôle des règles à chaque modification, avec un court délai pour ne pas interroger à chaque frappe.
  useEffect(() => {
    const id = ++seq.current;
    const handle = window.setTimeout(() => {
      startCheck(async () => {
        const res = await checkMoveAction({ sessionId: session.id, date, time, roomId: roomId === NO_ROOM ? "" : roomId, version: session.version });
        if (id === seq.current) setCheck(res);
      });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [date, time, roomId, session.id, session.version]);

  const issues = check?.issues ?? [];
  const needsDerogation = issues.length > 0 && issues.every((i) => i.derogable);
  const blocked = issues.some((i) => !i.derogable);

  const submit = () => {
    startSave(async () => {
      const res = await moveSessionAction(input());
      setResult(res);
      if (res.ok) {
        router.refresh();
        onDone();
      }
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="text-fg-muted">
        {published
          ? "Cette séance est publiée : le changement sera notifié aux étudiants et aux enseignants concernés."
          : "Cette séance est dans un brouillon : le déplacement n’est visible de personne tant que le brouillon n’est pas publié."}
      </p>
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1.6fr]">
        <TextField label="Jour" type="date" value={date} onChange={setDate} isRequired />
        <TextField label="Heure de début" type="time" value={time} onChange={setTime} isRequired description="Un créneau de la grille, par exemple 09:45." />
        <Select
          label="Salle"
          selectedKey={roomId}
          onSelectionChange={(k) => setRoomId(String(k))}
          options={[{ id: NO_ROOM, label: "Aucune salle" }, ...rooms.map((r) => ({ id: r.id, label: `${r.name} (${r.capacity} places)` }))]}
        />
      </div>

      <div role="region" aria-label="Contrôle des règles" aria-live="polite" aria-busy={checking} className="rounded-md border border-border bg-surface-muted p-3 text-base">
        {check == null ? (
          <p className="text-fg-muted">Contrôle des règles en cours…</p>
        ) : issues.length === 0 ? (
          <p className="flex items-start gap-2">
            <StatusIcon tone="success" className="mt-1 size-4" />
            <span>{check.message}</span>
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="flex items-start gap-2 font-medium">
              <StatusIcon tone={blocked ? "danger" : "warning"} className="mt-1 size-4" />
              <span>{blocked ? `Déplacement refusé. ${check.message}` : check.message}</span>
            </p>
            <ul className="flex flex-col gap-1.5 pl-6">
              {issues.map((i, n) => (
                <li key={`${i.rule}-${n}`} className="list-disc">
                  {i.message}
                  {i.derogable ? " Une dérogation motivée est possible." : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {needsDerogation ? (
        <TextArea label="Motif de la dérogation" value={derogation} onChange={setDerogation} rows={2} isRequired description="Il sera consigné dans le journal d’audit et listé dans le rapport de vérification." />
      ) : null}
      {published ? <TextArea label="Motif du changement" value={reason} onChange={setReason} rows={2} isRequired description="Communiqué aux personnes concernées avec les dates avant et après." /> : null}

      {result && !result.ok ? (
        <p role="alert" className="font-medium text-danger-fg">
          {result.message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" isDisabled={saving || checking || blocked || (needsDerogation && derogation.trim().length < 5) || (published && reason.trim().length < 3)}>
          {saving ? "Enregistrement…" : needsDerogation ? "Déplacer avec dérogation" : "Déplacer la séance"}
        </Button>
        <Button variant="secondary" onPress={onDone}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
