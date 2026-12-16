"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Select } from "@/ui";
import { linkSessionPage } from "./actions";

/** Choix de la page de cours d'une séance (Session.coursePageId), avec la proposition tirée de la progression. */
export function LinkSessionForm({
  sessionId,
  pages,
  linkedPageId,
  suggestion,
}: {
  sessionId: string;
  pages: { id: string; label: string }[];
  linkedPageId: string | null;
  suggestion: { id: string; title: string } | null;
}) {
  const router = useRouter();
  const [pageId, setPageId] = useState<string | null>(linkedPageId ?? suggestion?.id ?? null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(id: string | null) {
    setError(null);
    setMessage(null);
    start(async () => {
      const res = await linkSessionPage({ sessionId, pageId: id });
      if (res.ok) {
        setMessage(id ? "Page associée à la séance." : "Association retirée.");
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <form
      className="flex max-w-xl flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pageId) {
          setError("Choisissez une page.");
          return;
        }
        save(pageId);
      }}
    >
      <Select label="Page de cours de cette séance" options={pages.map((p) => ({ id: p.id, label: p.label }))} selectedKey={pageId} onSelectionChange={(k) => setPageId(k as string)} />
      {suggestion && !linkedPageId ? (
        <p className="text-sm text-fg-muted">Proposition tirée de la progression : « {suggestion.title} ». Confirmez pour l’enregistrer sur la séance.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isPending={pending}>
          {linkedPageId ? "Changer la page associée" : "Associer cette page"}
        </Button>
        {linkedPageId ? (
          <Button variant="secondary" isDisabled={pending} onPress={() => save(null)}>
            Retirer l’association
          </Button>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="text-sm text-fg-muted">
        {message}
      </p>
      {error ? (
        <p role="alert" className="font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </form>
  );
}
