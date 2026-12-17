"use client";

import { FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, TextField } from "@/ui";
import { importerDocument } from "./actions";

/** Import d'un document (Word, PDF, Markdown, texte, Google Doc partagé) en page brouillon. */
export function ImporterDocument({ spaceId }: { spaceId: string }) {
  const router = useRouter();
  const [lien, setLien] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <section aria-labelledby="org-importer" className="flex flex-col gap-3">
      <h3 id="org-importer" className="text-base font-semibold">
        Importer un document
      </h3>
      <p className="text-fg-muted">Word (.docx), PDF, Markdown ou texte, ou un Google Doc partagé par lien. Le document devient une page brouillon que vous relisez avant de publier.</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          fd.set("spaceId", spaceId);
          fd.set("lien", lien);
          setError(null);
          start(async () => {
            const r = await importerDocument(fd);
            if (r.ok) router.push(`/cours/${spaceId}/${r.pageId}/editer`);
            else setError(r.error);
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 font-medium">
            Fichier (8 Mo au plus)
            <input type="file" name="fichier" accept=".docx,.pdf,.md,.markdown,.txt" className="min-h-11 rounded-md border border-border bg-surface px-2 py-2 font-normal" />
          </label>
          <TextField label="Ou lien d’un Google Doc" type="url" value={lien} onChange={setLien} description="Le document doit être partagé avec « Toute personne disposant du lien »." />
        </div>
        {error ? (
          <p role="alert" className="font-medium text-danger-fg">
            {error}
          </p>
        ) : null}
        <div>
          <Button type="submit" variant="secondary" isPending={pending}>
            <FileUp aria-hidden />
            {pending ? "Import…" : "Importer et relire"}
          </Button>
        </div>
      </form>
    </section>
  );
}
