"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, DialogTrigger, Select } from "@/ui";
import { createSpace } from "./actions";

export interface MatiereSansEspace {
  courseId: string;
  label: string;
}

/** Bouton visible « Créer un cours » : ouvre l'espace de la matière choisie, prêt à recevoir ses pages. */
export function CreerCours({ matieres }: { matieres: MatiereSansEspace[] }) {
  const router = useRouter();
  const [choix, setChoix] = useState<string | null>(matieres[0]?.courseId ?? null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <DialogTrigger>
      <Button>
        <Plus aria-hidden />
        Créer un cours
      </Button>
      <Dialog title="Créer un cours" description="Un cours est l’espace de pages d’une matière de votre semestre.">
        {({ close }) =>
          matieres.length === 0 ? (
            <div className="flex flex-col gap-4">
              <p>Toutes vos matières ont déjà un espace de cours : ouvrez-en un dans « Mes cours » pour y ajouter des pages.</p>
              <div className="flex justify-end">
                <Button variant="secondary" onPress={close}>
                  Fermer
                </Button>
              </div>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!choix) return;
                setError(null);
                start(async () => {
                  const res = await createSpace({ courseId: choix });
                  if (res.ok) {
                    close();
                    router.push(`/cours/${res.spaceId}`);
                  } else setError(res.error);
                });
              }}
            >
              <Select label="Matière" options={matieres.map((m) => ({ id: m.courseId, label: m.label }))} selectedKey={choix} onSelectionChange={(k) => setChoix(String(k))} isRequired />
              {error ? (
                <p role="alert" className="font-medium text-danger-fg">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isPending={pending}>
                  {pending ? "Création…" : "Créer le cours"}
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </DialogTrigger>
  );
}
