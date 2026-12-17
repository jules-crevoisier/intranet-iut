"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog } from "@/ui";
import { changeSpaceStatus } from "./actions";

/** Passage d'une version à « active » (la précédente part en archives) ou en archives, avec confirmation. */
export function SpaceStatusActions({ spaceId, status, yearLabel }: { spaceId: string; status: "ACTIVE" | "ARCHIVEE" | "A_VENIR"; yearLabel: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<"ACTIVE" | "ARCHIVEE" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (status === "ARCHIVEE") return null;
  const to = status === "A_VENIR" ? "ACTIVE" : "ARCHIVEE";

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button variant={to === "ACTIVE" ? "primary" : "secondary"} isPending={pending} onPress={() => setOpen(to)}>
          {to === "ACTIVE" ? `Rendre active la version ${yearLabel}` : `Archiver la version ${yearLabel}`}
        </Button>
      </div>
      <p className="max-w-prose text-sm text-fg-muted">
        {to === "ACTIVE"
          ? "Les étudiants verront cette version à la place de l’actuelle, qui passera en archives (lecture seule). Les pages en brouillon restent invisibles tant qu’elles ne sont pas publiées."
          : "La version passe en lecture seule : plus personne ne peut la modifier. Elle reste lisible par les étudiants de l’année concernée."}
      </p>
      {error ? (
        <p role="alert" className="font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        isOpen={open !== null}
        onOpenChange={(o) => !o && setOpen(null)}
        title={to === "ACTIVE" ? "Rendre cette version active ?" : "Archiver cette version ?"}
        description={
          to === "ACTIVE"
            ? `La version ${yearLabel} devient celle que voient les étudiants ; la version active actuelle de cette matière passe en archives.`
            : `La version ${yearLabel} ne sera plus modifiable. Pour la réutiliser, il faudra la dupliquer vers une autre année.`
        }
        confirmLabel={to === "ACTIVE" ? "Rendre active" : "Archiver"}
        destructive={to === "ARCHIVEE"}
        onConfirm={() => {
          setError(null);
          start(async () => {
            const res = await changeSpaceStatus({ spaceId, to });
            if (res.ok) router.refresh();
            else setError(res.error);
          });
        }}
      />
    </div>
  );
}
