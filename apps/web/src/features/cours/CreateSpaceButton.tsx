"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/ui";
import { createSpace } from "./actions";

/** Crée l'espace de cours d'une matière qui n'en a pas encore, puis l'ouvre. */
export function CreateSpaceButton({ courseId, label }: { courseId: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        isPending={pending}
        onPress={() =>
          start(async () => {
            setError(null);
            const res = await createSpace({ courseId });
            if (res.ok) router.push(`/cours/${res.spaceId}`);
            else setError(res.error);
          })
        }
      >
        {pending ? "Création…" : "Créer l’espace de cours"}
        <span className="sr-only"> : {label}</span>
      </Button>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
