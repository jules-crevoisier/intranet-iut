"use client";

import { Paperclip, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, showToast } from "@/ui";
import { joindreFichier, retirerFichier } from "./actions";

/** Ajout et retrait de fichiers joints, pour l'équipe de la matière. */
export function JoindreFichier({ spaceId, pageId, fichiers }: { spaceId: string; pageId: string; fichiers: { id: string; fileName: string }[] }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [aRetirer, setARetirer] = useState<{ id: string; fileName: string } | null>(null);

  return (
    <section aria-labelledby="gerer-pj" className="flex max-w-[68ch] flex-col gap-3">
      <h2 id="gerer-pj" className="text-lg font-semibold">
        Gérer les fichiers joints
      </h2>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          fd.set("spaceId", spaceId);
          fd.set("pageId", pageId);
          setError(null);
          start(async () => {
            const r = await joindreFichier(fd);
            if (r.ok) {
              showToast({ title: "Fichier joint", tone: "success" });
              if (ref.current) ref.current.value = "";
              router.refresh();
            } else setError(r.error);
          });
        }}
      >
        <label className="flex flex-col gap-1 font-medium">
          Fichier (8 Mo au plus)
          <input ref={ref} type="file" name="fichier" required className="min-h-11 rounded-md border border-border bg-surface px-2 py-2 font-normal" />
        </label>
        <Button type="submit" variant="secondary" isPending={pending}>
          <Paperclip aria-hidden />
          Joindre
        </Button>
      </form>
      {error ? (
        <p role="alert" className="font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
      {fichiers.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {fichiers.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3">
              <span className="break-all">{f.fileName}</span>
              <Button variant="ghost" onPress={() => setARetirer(f)} aria-label={`Retirer le fichier ${f.fileName}`}>
                <Trash2 aria-hidden />
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <ConfirmDialog
        isOpen={aRetirer !== null}
        onOpenChange={(o) => !o && setARetirer(null)}
        title="Retirer ce fichier ?"
        description={aRetirer ? `« ${aRetirer.fileName} » ne sera plus téléchargeable.` : ""}
        confirmLabel="Retirer"
        onConfirm={async () => {
          if (!aRetirer) return;
          const r = await retirerFichier({ spaceId, pageId, attachmentId: aRetirer.id });
          setARetirer(null);
          if (r.ok) router.refresh();
          else setError(r.error);
        }}
      />
    </section>
  );
}
