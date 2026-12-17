"use client";

import { Plus, StickyNote } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, ConfirmDialog, Dialog, TextArea, showToast, soumettre } from "@/ui";
import { enregistrerNote, supprimerNote, type EtatNote } from "./actions-notes";

export interface NoteVue {
  id: string;
  texte: string;
}

/** Notes personnelles d'un jour : liste dans la case, bouton d'ajout, édition et suppression dans une boîte de dialogue. */
export function NotesJour({ jour, libelle, notes, avecLibelle = false }: { jour: string; libelle: string; notes: NoteVue[]; avecLibelle?: boolean }) {
  const [edition, setEdition] = useState<{ id: string; texte: string } | null>(null);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [etat, action, enCours] = useActionState(
    async (prev: EtatNote | null, fd: FormData) => {
      const r = await enregistrerNote(prev, fd);
      if (r.ok) {
        setEdition(null);
        showToast({ title: r.message, tone: "success" });
      }
      return r;
    },
    null as EtatNote | null,
  );
  return (
    <>
      {notes.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => setEdition({ id: n.id, texte: n.texte })}
          title={n.texte}
          aria-label={`Ma note du ${libelle} : ${n.texte}. Modifier`}
          className="flex min-h-6 items-start gap-1 rounded-md border border-dashed border-fg-muted bg-surface px-1.5 py-1 text-left text-sm font-semibold text-fg"
        >
          <StickyNote aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span className="line-clamp-2">{n.texte}</span>
        </button>
      ))}
      {avecLibelle ? (
        <button
          type="button"
          onClick={() => setEdition({ id: "", texte: "" })}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-md px-2 font-medium text-accent outline-none hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9"
        >
          <Plus aria-hidden className="size-4" /> Ajouter une note
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setEdition({ id: "", texte: "" })}
          aria-label={`Ajouter une note le ${libelle}`}
          className="mt-auto inline-flex size-8 items-center justify-center self-end rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg"
        >
          <Plus aria-hidden className="size-4" />
        </button>
      )}
      <Dialog title={edition?.id ? `Ma note du ${libelle}` : `Nouvelle note le ${libelle}`} description="Visible de vous seul : rendu à préparer, rappel, rendez-vous." isOpen={!!edition} onOpenChange={(o) => !o && setEdition(null)} size="sm">
        {({ close }) =>
          edition ? (
            <form onSubmit={soumettre(action)} className="flex flex-col gap-4">
              <input type="hidden" name="id" value={edition.id} />
              <input type="hidden" name="jour" value={jour} />
              <TextArea label="Note" name="texte" defaultValue={edition.texte} isRequired maxLength={300} isInvalid={!!etat?.erreur} errorMessage={etat?.erreur} autoFocus />
              {etat && !etat.ok && !etat.erreur ? (
                <p role="alert" className="text-danger-fg">
                  {etat.message}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-between gap-2">
                {edition.id ? (
                  <Button variant="danger" onPress={() => setASupprimer(edition.id)}>
                    Supprimer
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button variant="secondary" onPress={close}>
                    Annuler
                  </Button>
                  <Button type="submit" isDisabled={enCours}>
                    Enregistrer
                  </Button>
                </div>
              </div>
            </form>
          ) : null
        }
      </Dialog>
      <ConfirmDialog
        title="Supprimer cette note ?"
        description="La note disparaît de votre agenda."
        confirmLabel="Supprimer"
        isOpen={!!aSupprimer}
        onOpenChange={(o) => !o && setASupprimer(null)}
        onConfirm={async () => {
          const r = await supprimerNote(aSupprimer!);
          showToast({ title: r.message, tone: r.ok ? "success" : "danger" });
          setASupprimer(null);
          setEdition(null);
        }}
      />
    </>
  );
}
