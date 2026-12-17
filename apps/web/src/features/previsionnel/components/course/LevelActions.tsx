"use client";

import { useState } from "react";
import { Button, ConfirmDialog, Dialog, TextArea } from "@/ui";
import { changeCourseLevel, requestCourseReopen, type LevelAction } from "../../actions";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

type Ask = null | { kind: "RETURN" | "UNLOCK" | "REOPEN"; title: string; label: string; confirm: string; hint: string };

/** Boutons du circuit de validation : l'enseignant soumet, le responsable de formation valide, le responsable EDT verrouille. */
export function LevelActions({ course }: { course: CourseDetail }) {
  const { pending, status, run, clear } = useRunner();
  const [ask, setAsk] = useState<Ask>(null);
  const [text, setText] = useState("");
  const [confirmOff, setConfirmOff] = useState(false);
  const p = course.perms;

  const go = (a: LevelAction, comment?: string) => run(() => changeCourseLevel(course.id, a, comment));
  const open = (a: NonNullable<Ask>) => {
    setText("");
    clear();
    setAsk(a);
  };

  const canDeactivate = p.validate;
  const any = p.submit || p.validate || p.lock || p.unlock || p.requestReopen || canDeactivate;
  if (!any) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {p.submit ? <Button isDisabled={pending} onPress={() => go("SUBMIT")}>Soumettre à validation</Button> : null}
        {p.validate ? <Button isDisabled={pending} onPress={() => go("VALIDATE")}>Valider la fiche</Button> : null}
        {p.validate ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => open({ kind: "RETURN", title: "Renvoyer la fiche avec un commentaire", label: "Commentaire pour le responsable de la matière", confirm: "Renvoyer la fiche", hint: "Expliquez ce qu’il faut corriger." })}>
            Renvoyer avec un commentaire
          </Button>
        ) : null}
        {p.lock ? <Button isDisabled={pending} onPress={() => go("LOCK")}>Verrouiller la matière</Button> : null}
        {p.unlock ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => open({ kind: "UNLOCK", title: "Déverrouiller la matière", label: "Motif du déverrouillage (journalisé)", confirm: "Déverrouiller", hint: "Indiquez pourquoi la matière est rouverte." })}>
            Déverrouiller
          </Button>
        ) : null}
        {p.requestReopen ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => open({ kind: "REOPEN", title: "Demander la réouverture", label: "Motif de la demande", confirm: "Envoyer la demande", hint: "Précisez ce qui doit être modifié et pourquoi." })}>
            Demander la réouverture
          </Button>
        ) : null}
        {canDeactivate && course.level !== "HORS_SERVICE" && course.level !== "VERROUILLEE" ? (
          <Button variant="ghost" isDisabled={pending} onPress={() => setConfirmOff(true)}>Mettre hors service</Button>
        ) : null}
      </div>
      <StatusMessage status={status} />

      <Dialog isOpen={!!ask} onOpenChange={(o) => !o && setAsk(null)} title={ask?.title ?? ""} size="md">
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ask) return;
              const kind = ask.kind;
              run(
                () => (kind === "REOPEN" ? requestCourseReopen(course.id, text) : changeCourseLevel(course.id, kind, text)),
                (r) => r.ok && close(),
              );
            }}
          >
            <TextArea
              label={ask?.label ?? ""}
              description={ask?.hint}
              isRequired
              value={text}
              onChange={setText}
              isInvalid={!!(fieldError(status, "comment") ?? fieldError(status, "reason"))}
              errorMessage={fieldError(status, "comment") ?? fieldError(status, "reason")}
            />
            <StatusMessage status={status} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>Annuler</Button>
              <Button type="submit" isDisabled={pending}>{ask?.confirm}</Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        isOpen={confirmOff}
        onOpenChange={setConfirmOff}
        title="Mettre la matière hors service ?"
        description="La matière sort de la maquette et des contrôles. Elle n’est plus modifiable."
        confirmLabel="Mettre hors service"
        onConfirm={() => go("DEACTIVATE")}
      />
    </div>
  );
}
