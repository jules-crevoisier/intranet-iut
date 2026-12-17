"use client";

import NextLink from "next/link";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, Select, TextArea, TextField } from "@/ui";
import { addCourseRequirement, addPlacementWish, deleteCourseRequirement, deletePlacementWish } from "../../actions";
import { SESSION_KIND_LABEL, WEEKDAY_LABEL, capitalize, fmtMinutes } from "../../lib/labels";
import { timeOptions } from "../../lib/time-options";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

const ROOM_LABEL: Record<string, string> = { AMPHI: "Amphithéâtre", SALLE_TD: "Salle de TD", SALLE_INFO: "Salle informatique", LABO: "Laboratoire", STUDIO: "Studio", AUTRE: "Autre type de salle" };
const WISH_LABEL: Record<string, string> = {
  JOUR_PREFERE: "Jour préféré",
  JOUR_A_EVITER: "Jour à éviter",
  PLAGE_PREFEREE: "Plage horaire préférée",
  PLAGE_A_EVITER: "Plage horaire à éviter",
  SALLE_PREFEREE: "Salle préférée",
  ENCHAINEMENT: "Séances consécutives souhaitées",
};
const NONE = "none";

export function NeedsEditor({ course }: { course: CourseDetail }) {
  const editable = course.perms.logistics;
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      {!editable ? <p className="text-fg-muted">{course.perms.reason ?? "Vous ne pouvez pas modifier les besoins et souhaits de cette matière."}</p> : null}
      <Requirements course={course} editable={editable} />
      <Wishes course={course} editable={editable} />
      <UpcomingSessions course={course} />
    </div>
  );
}

function Requirements({ course, editable }: { course: CourseDetail; editable: boolean }) {
  const { pending, status, run } = useRunner();
  const [del, setDel] = useState<string | null>(null);
  const [sessionKind, setSessionKind] = useState(NONE);
  const [roomType, setRoomType] = useState(NONE);
  const [equipment, setEquipment] = useState("");
  const [material, setMaterial] = useState("");
  const [note, setNote] = useState("");
  return (
    <section aria-labelledby="besoins" className="flex flex-col gap-4">
      <h3 id="besoins" className="text-lg font-semibold">Besoins logistiques</h3>
      {course.requirements.length === 0 ? <p className="text-fg-muted">Aucun besoin logistique renseigné.</p> : (
        <ul className="flex flex-col gap-2">
          {course.requirements.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface p-3">
              <p>
                <strong>{r.sessionKind ? `Séances de type ${SESSION_KIND_LABEL[r.sessionKind] ?? r.sessionKind}` : "Toutes les séances"}</strong>
                {r.roomType ? ` : ${ROOM_LABEL[r.roomType] ?? r.roomType}` : ""}
                {r.equipment.length ? `. Équipements : ${r.equipment.join(", ")}` : ""}
                {r.material.length ? `. Matériel à emprunter : ${r.material.join(", ")}` : ""}
                {r.note ? `. ${r.note}` : ""}
              </p>
              {editable ? <Button variant="ghost" aria-label={`Supprimer le besoin : ${r.sessionKind ? SESSION_KIND_LABEL[r.sessionKind] : "toutes les séances"}${r.roomType ? ", " + ROOM_LABEL[r.roomType] : ""}`} isDisabled={pending} onPress={() => setDel(r.id)}><Trash2 aria-hidden /> Supprimer</Button> : null}
            </li>
          ))}
        </ul>
      )}
      {editable ? (
        <form
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addCourseRequirement(course.id, { sessionKind: sessionKind === NONE ? "" : sessionKind, roomType: roomType === NONE ? "" : roomType, equipment, material, note }), (r) => {
              if (r.ok) { setEquipment(""); setMaterial(""); setNote(""); setSessionKind(NONE); setRoomType(NONE); }
            });
          }}
        >
          <h4 className="font-semibold">Ajouter un besoin</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type de séance concerné" selectedKey={sessionKind} onSelectionChange={(k) => setSessionKind(String(k))} options={[{ id: NONE, label: "Toutes les séances" }, ...["CM", "TD", "TP", "PTUT"].map((k) => ({ id: k, label: SESSION_KIND_LABEL[k]! }))]} errorMessage={fieldError(status, "sessionKind")} />
            <Select label="Type de salle" selectedKey={roomType} onSelectionChange={(k) => setRoomType(String(k))} options={[{ id: NONE, label: "Aucune exigence" }, ...Object.entries(ROOM_LABEL).map(([id, label]) => ({ id, label }))]} errorMessage={fieldError(status, "roomType")} />
            <TextField label="Équipements de salle" description="Séparés par des virgules, par exemple : vidéoprojecteur, postes Mac" value={equipment} onChange={setEquipment} />
            <TextField label="Matériel à emprunter" description="Séparé par des virgules, par exemple : caméras, trépieds" value={material} onChange={setMaterial} />
          </div>
          <TextArea label="Précision" rows={2} value={note} onChange={setNote} />
          <StatusMessage status={status} />
          <div><Button type="submit" isDisabled={pending}>Ajouter le besoin</Button></div>
        </form>
      ) : null}
      <ConfirmDialog isOpen={!!del} onOpenChange={(o) => !o && setDel(null)} title="Supprimer ce besoin ?" description="Le responsable de l’emploi du temps ne le verra plus." confirmLabel="Supprimer" onConfirm={() => del && run(() => deleteCourseRequirement(course.id, del))} />
    </section>
  );
}

function Wishes({ course, editable }: { course: CourseDetail; editable: boolean }) {
  const { pending, status, run } = useRunner();
  const [del, setDel] = useState<string | null>(null);
  const [kind, setKind] = useState("JOUR_A_EVITER");
  const [weekday, setWeekday] = useState(NONE);
  const [start, setStart] = useState(NONE);
  const [end, setEnd] = useState(NONE);
  const [weight, setWeight] = useState("3");
  const [note, setNote] = useState("");
  const times = [{ id: NONE, label: "Non précisée" }, ...timeOptions()];
  return (
    <section aria-labelledby="souhaits" className="flex flex-col gap-4">
      <h3 id="souhaits" className="text-lg font-semibold">Souhaits de placement</h3>
      <p className="max-w-3xl text-fg-muted">Un souhait de placement de matière est distinct d’une contrainte personnelle d’enseignant. Il est instruit de la même façon quand il réduit les possibilités de placement.</p>
      {course.wishes.length === 0 ? <p className="text-fg-muted">Aucun souhait de placement renseigné.</p> : (
        <ul className="flex flex-col gap-2">
          {course.wishes.map((w) => (
            <li key={w.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface p-3">
              <p>
                <strong>{WISH_LABEL[w.kind] ?? w.kind}</strong>
                {w.weekday ? ` : ${capitalize(WEEKDAY_LABEL[w.weekday] ?? "")}` : ""}
                {w.startMinute != null && w.endMinute != null ? `, de ${fmtMinutes(w.startMinute)} à ${fmtMinutes(w.endMinute)}` : ""}
                {`, poids ${w.weight} sur 10`}
                {w.note ? `. Justification : ${w.note}` : ""}
                {w.author ? ` (${w.author})` : ""}
              </p>
              {editable ? <Button variant="ghost" aria-label={`Supprimer le souhait : ${WISH_LABEL[w.kind] ?? w.kind}`} isDisabled={pending} onPress={() => setDel(w.id)}><Trash2 aria-hidden /> Supprimer</Button> : null}
            </li>
          ))}
        </ul>
      )}
      {editable ? (
        <form
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addPlacementWish(course.id, { kind, weekday: weekday === NONE ? null : weekday, startMinute: start === NONE ? null : start, endMinute: end === NONE ? null : end, weight, note }), (r) => {
              if (r.ok) { setNote(""); setWeekday(NONE); setStart(NONE); setEnd(NONE); }
            });
          }}
        >
          <h4 className="font-semibold">Ajouter un souhait</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type de souhait" selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} options={Object.entries(WISH_LABEL).filter(([id]) => id !== "SALLE_PREFEREE").map(([id, label]) => ({ id, label }))} errorMessage={fieldError(status, "kind")} />
            <Select label="Jour" selectedKey={weekday} onSelectionChange={(k) => setWeekday(String(k))} options={[{ id: NONE, label: "Non précisé" }, ...[1, 2, 3, 4, 5].map((d) => ({ id: String(d), label: capitalize(WEEKDAY_LABEL[d]!) }))]} isInvalid={!!fieldError(status, "weekday")} errorMessage={fieldError(status, "weekday")} />
            <Select label="Heure de début" selectedKey={start} onSelectionChange={(k) => setStart(String(k))} options={times} />
            <Select label="Heure de fin" selectedKey={end} onSelectionChange={(k) => setEnd(String(k))} options={times} isInvalid={!!fieldError(status, "endMinute")} errorMessage={fieldError(status, "endMinute")} />
            <TextField label="Poids de 1 (faible) à 10 (fort)" inputMode="numeric" value={weight} onChange={setWeight} isInvalid={!!fieldError(status, "weight")} errorMessage={fieldError(status, "weight")} />
          </div>
          <TextArea label="Justification pour le responsable de l’emploi du temps" isRequired rows={2} value={note} onChange={setNote} isInvalid={!!fieldError(status, "note")} errorMessage={fieldError(status, "note")} />
          <StatusMessage status={status} />
          <div><Button type="submit" isDisabled={pending}>Ajouter le souhait</Button></div>
        </form>
      ) : null}
      <ConfirmDialog isOpen={!!del} onOpenChange={(o) => !o && setDel(null)} title="Supprimer ce souhait ?" description="Il ne sera plus pris en compte pour le placement." confirmLabel="Supprimer" onConfirm={() => del && run(() => deletePlacementWish(course.id, del))} />
    </section>
  );
}

/** Prochaines séances publiées : liens vers la séance, sa salle et le matériel à emprunter (liens harmonisés entre modules). */
function UpcomingSessions({ course }: { course: CourseDetail }) {
  const fmt = (iso: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(iso));
  return (
    <section aria-labelledby="seances" className="flex flex-col gap-3">
      <h3 id="seances" className="text-lg font-semibold">Prochaines séances</h3>
      {course.upcomingSessions.length === 0 ? (
        <p className="text-fg-muted">Aucune séance publiée à venir pour cette matière.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {course.upcomingSessions.map((x) => (
            <li key={x.id} className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-3">
              <span className="flex flex-wrap items-center gap-x-3">
                <NextLink href={`/cours/seance/${x.id}`} className="font-medium text-accent underline underline-offset-[3px]">{SESSION_KIND_LABEL[x.kind] ?? x.kind}, {fmt(x.startsAt)}</NextLink>
                {x.room ? <NextLink href={`/salles/${x.room.id}`} className="text-accent underline underline-offset-[3px]">Salle {x.room.label}</NextLink> : <span className="text-fg-muted">Salle non attribuée</span>}
              </span>
              {x.needs.length ? (
                <ul className="flex flex-wrap gap-x-4 text-sm">
                  {x.needs.map((n) => (
                    <li key={n.id}>
                      <NextLink href={`/materiel/emprunter?besoin=${n.id}`} className="text-accent underline underline-offset-[3px]">Emprunter : {n.category}</NextLink>
                      <span className="text-fg-muted"> (à réserver avant le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" }).format(new Date(n.deadline))})</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
