"use client";

import { useState } from "react";
import { BookOpen, DoorOpen, FileText, Package } from "lucide-react";
import { Button, Dialog, Link, StatusBadge } from "@/ui";
import { formatDayLong, formatDuration, formatInstant, formatRange } from "./dates";
import { changeKindLabels, kindLabels } from "./labels";
import { MoveSessionForm, type RoomChoice } from "./MoveSessionForm";
import { stateLabels, type SessionView } from "./types";

export interface DetailLinks {
  cours: boolean;
  materiel: boolean;
  salles: boolean;
  previsionnel: boolean;
}

export interface EditorConfig {
  rooms: RoomChoice[];
}

/** Panneau de détail d'une séance. Les liens vers les autres modules sont masqués quand le module est indisponible. */
export function SessionDetail({
  session,
  links,
  editor,
  onClose,
}: {
  session: SessionView;
  links: DetailLinks;
  editor?: EditorConfig;
  onClose: () => void;
}) {
  const [moving, setMoving] = useState(false);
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

          {(links.cours || links.materiel || links.salles || links.previsionnel) && (
            <nav aria-label="Liens liés à la séance">
              <ul className="flex flex-col gap-2">
                {links.cours ? (
                  <li>
                    <Link href={`/cours?seance=${session.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                      <BookOpen aria-hidden className="size-4" /> Cours du jour
                    </Link>
                  </li>
                ) : null}
                {links.materiel ? (
                  <li>
                    <Link href={`/materiel?seance=${session.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                      <Package aria-hidden className="size-4" /> Matériel à emprunter pour ce cours
                    </Link>
                  </li>
                ) : null}
                {links.salles && session.room ? (
                  <li>
                    <Link href={`/salles?salle=${session.room.id}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
                      <DoorOpen aria-hidden className="size-4" /> Salle {session.room.name}
                    </Link>
                  </li>
                ) : null}
                {links.previsionnel ? (
                  <li>
                    <Link href={`/previsionnel?matiere=${session.courseId}`} className="inline-flex min-h-11 items-center gap-2 md:min-h-6">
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
              <div>
                <Button variant="secondary" onPress={() => setMoving(true)}>
                  Déplacer vers…
                </Button>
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
