"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, DoorOpen, FileText, Package } from "lucide-react";
import { Button, Dialog, Link, showToast, StatusBadge } from "@/ui";
import { refuseMoveAction, validateMoveAction } from "./actions";
import { formatDayLong, formatDuration, formatInstant, formatRange } from "./dates";
import { changeKindLabels, kindLabels, roomLabel } from "./labels";
import { MoveSessionForm, type RoomChoice } from "./MoveSessionForm";
import { AnnulerSeance } from "./SeanceManuelle";
import { stateLabels, type SessionView } from "./types";

export interface DetailLinks {
  cours: boolean;
  materiel: boolean;
  salles: boolean;
  previsionnel: boolean;
}

export interface EditorConfig {
  rooms: RoomChoice[];
  /** Séance publiée : le responsable peut aussi l'annuler. */
  cancellable?: boolean;
}

/** Panneau de détail d'une séance. Les liens vers les autres modules sont masqués quand le module est indisponible. */
export function SessionDetail({
  session,
  links,
  editor,
  validator,
  onClose,
}: {
  session: SessionView;
  links: DetailLinks;
  editor?: EditorConfig;
  /** Chef de département : peut valider ou refuser un déplacement demandé au-delà du seuil. */
  validator?: boolean;
  onClose: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const decide = (approve: boolean) =>
    startTransition(async () => {
      if (!session.pendingMove) return;
      const res = await (approve ? validateMoveAction : refuseMoveAction)(session.id, session.pendingMove.requestId);
      showToast({ title: res.ok ? "Fait" : "Action impossible", description: res.message, tone: res.ok ? "success" : "danger" }, 9000);
      router.refresh();
    });
  const states = stateLabels(session);
  const published = session.status === "PUBLIEE";
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      title={`${session.courseCode} ${session.courseTitle}`}
      description={`${kindLabels[session.kind] ?? session.kind}, ${formatDayLong(session.ymd, true)}, ${formatRange(session.startMinute, session.endMinute)}`}
    >
      {({ close }) => (
        <div className="flex flex-col gap-5">
          {states.length ? (
            <div className="flex flex-wrap gap-2">
              {states.map((s) => (
                <StatusBadge key={s} tone={s === "Annulée" ? "danger" : s === "Brouillon" ? "neutral" : "warning"}>
                  {s}
                </StatusBadge>
              ))}
            </div>
          ) : null}

          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
            <dt className="text-fg-muted">Date</dt>
            <dd>{formatDayLong(session.ymd, true)}</dd>
            <dt className="text-fg-muted">Horaire</dt>
            <dd>
              {formatRange(session.startMinute, session.endMinute)} ({formatDuration(session.endMinute - session.startMinute)})
            </dd>
            <dt className="text-fg-muted">Type</dt>
            <dd>{kindLabels[session.kind] ?? session.kind}</dd>
            <dt className="text-fg-muted">Groupes</dt>
            <dd>{session.groups.length ? session.groups.map((g) => g.name).join(", ") : "Aucun groupe"}</dd>
            <dt className="text-fg-muted">Enseignants</dt>
            <dd>{session.teachers.length ? session.teachers.map((t) => t.name).join(", ") : "Aucun enseignant affecté"}</dd>
            <dt className="text-fg-muted">Salle</dt>
            <dd>
              {session.room ? `${session.room.name}${session.room.building ? `, bâtiment ${session.room.building}` : ""}` : "Aucune salle affectée"}
            </dd>
            {session.note ? (
              <>
                <dt className="text-fg-muted">Remarque</dt>
                <dd>{session.note}</dd>
              </>
            ) : null}
          </dl>

          {session.pendingMove ? (
            <section aria-labelledby={`val-${session.id}`} className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
              <h3 id={`val-${session.id}`} className="font-semibold">
                Déplacement en attente de validation
              </h3>
              <p>
                Déplacement demandé vers {formatInstant(new Date(session.pendingMove.startsAt))}, salle {session.pendingMove.roomName ?? "aucune"}. Motif : {session.pendingMove.reason || "non précisé"}. Le seuil de séances publiées déplacées est atteint : le chef de département doit valider.
              </p>
              {validator ? (
                <div className="flex flex-wrap gap-2">
                  <Button isDisabled={pending} onPress={() => decide(true)}>
                    Valider ce déplacement
                  </Button>
                  <Button variant="secondary" isDisabled={pending} onPress={() => decide(false)}>
                    Refuser ce déplacement
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {session.equipmentNeeds.length ? (
            <section aria-labelledby={`mat-${session.id}`} className="flex flex-col gap-2">
              <h3 id={`mat-${session.id}`} className="font-semibold">
                Matériel à emprunter pour cette séance
              </h3>
              <ul className="flex flex-col gap-2">
                {session.equipmentNeeds.map((n) => (
                  <li key={n.id} className="flex flex-col gap-1">
                    <p>
                      <span className="font-medium">{n.categoryName}</span>, {n.quantityPerStudent} par étudiant, à emprunter avant le {formatInstant(new Date(n.deadline))}.
                    </p>
                    {n.instruction ? <p className="text-fg-muted">{n.instruction}</p> : null}
                    {links.materiel ? (
                      <Link href={`/materiel/emprunter?besoin=${n.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                        <Package aria-hidden className="size-4" /> Emprunter : {n.categoryName}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {(links.cours || links.salles || links.previsionnel) && (
            <nav aria-label="Liens liés à la séance">
              <ul className="flex flex-col gap-2">
                {links.cours ? (
                  <li>
                    {session.coursePageId ? (
                      <Link href={`/cours/seance/${session.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                        <BookOpen aria-hidden className="size-4" /> Cours du jour
                      </Link>
                    ) : (
                      <p className="flex items-center gap-2 text-fg-muted">
                        <BookOpen aria-hidden className="size-4" /> Aucune page de cours n’est liée à cette séance.
                      </p>
                    )}
                  </li>
                ) : null}
                {links.salles && session.room ? (
                  <li>
                    <Link href={`/salles/${session.room.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                      <DoorOpen aria-hidden className="size-4" /> {roomLabel(session.room.name)}
                    </Link>
                  </li>
                ) : null}
                {links.previsionnel ? (
                  <li>
                    <Link href={`/previsionnel/matieres/${session.courseId}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                      <FileText aria-hidden className="size-4" /> Fiche matière
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
          )}

          <section aria-labelledby={`hist-${session.id}`} className="flex flex-col gap-2">
            <h3 id={`hist-${session.id}`} className="font-semibold">
              Historique des changements
            </h3>
            {session.changes.length === 0 ? (
              <p className="text-fg-muted">Aucun changement depuis la publication.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {session.changes.map((c) => (
                  <li key={c.id}>
                    <p className="font-medium">
                      {changeKindLabels[c.kind] ?? c.kind}, le {formatInstant(new Date(c.createdAt))}
                    </p>
                    <p className="text-fg-muted">
                      Avant : {c.before}. Après : {c.after}.{c.reason ? ` Motif : ${c.reason}.` : ""} {c.notified ? "Personnes notifiées." : "Notification non envoyée."}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {editor ? (
            moving ? (
              <section aria-labelledby={`move-${session.id}`} className="flex flex-col gap-3">
                <h3 id={`move-${session.id}`} className="font-semibold">
                  Déplacer vers…
                </h3>
                <MoveSessionForm session={session} rooms={editor.rooms} published={published} onDone={() => setMoving(false)} />
              </section>
            ) : session.cancelled ? null : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onPress={() => setMoving(true)}>
                  Déplacer vers…
                </Button>
                {editor.cancellable && published ? <AnnulerSeance sessionId={session.id} titre={`${session.courseCode} ${session.courseTitle}`} /> : null}
              </div>
            )
          ) : null}

          <div className="flex justify-end">
            <Button variant="secondary" onPress={close}>
              Fermer
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
