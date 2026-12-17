"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, RadioGroup, Select } from "@/ui";
import { duplicateSpace } from "./actions";
import { duplicationModes, type DuplicationMode } from "./duplication";

export function DuplicateForm({ sourceSpaceId, targets }: { sourceSpaceId: string; targets: { courseId: string; yearLabel: string; hasContent: boolean }[] }) {
  const router = useRouter();
  const available = targets.filter((t) => !t.hasContent);
  const [target, setTarget] = useState<string | null>(available[0]?.courseId ?? null);
  const [mode, setMode] = useState<DuplicationMode>("tout");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (targets.length === 0) {
    return (
      <p className="max-w-prose text-fg-muted">
        Aucune année plus récente n’existe pour cette matière. Créez d’abord la matière de l’année suivante dans le Prévisionnel : elle apparaîtra ici comme destination.
      </p>
    );
  }
  if (available.length === 0) {
    return <p className="max-w-prose text-fg-muted">Les années suivantes contiennent déjà des pages : la duplication les écraserait, elle est donc désactivée.</p>;
  }

  return (
    <form
      className="flex max-w-xl flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!target) {
          setError("Choisissez l’année de destination.");
          return;
        }
        setError(null);
        start(async () => {
          const res = await duplicateSpace({ sourceSpaceId, targetCourseId: target, mode });
          if (res.ok) router.push(`/cours/${res.spaceId}`);
          else setError(res.error);
        });
      }}
    >
      <Select
        label="Année de destination"
        options={available.map((t) => ({ id: t.courseId, label: t.yearLabel }))}
        selectedKey={target}
        onSelectionChange={(k) => setTarget(k as string)}
      />
      <RadioGroup label="Ce qu’il faut copier" value={mode} onChange={(v) => setMode(v as DuplicationMode)} options={duplicationModes.map((m) => ({ value: m.id, label: m.label, description: m.description }))} />
      <p className="text-sm text-fg-muted">
        Les nouvelles pages sont créées en brouillon et restent invisibles des étudiants. Les fichiers joints ne sont pas copiés. L’année source n’est pas modifiée.
      </p>
      <div>
        <Button type="submit" isPending={pending}>
          {pending ? "Duplication en cours…" : "Dupliquer vers cette année"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </form>
  );
}
