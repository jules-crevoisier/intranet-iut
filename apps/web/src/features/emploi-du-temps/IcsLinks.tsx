"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, RefreshCcw } from "lucide-react";
import { Button, ConfirmDialog, showToast, TextField } from "@/ui";
import { regenerateIcsTokenAction } from "./actions";
import type { IcsKind } from "./ics-token";

export interface IcsRow {
  kind: IcsKind;
  id: string;
  label: string;
  url: string;
}

/** Liste des flux ICS : copie du lien et régénération (l'ancien lien cesse de fonctionner). */
export function IcsLinks({ rows }: { rows: IcsRow[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const copy = async (row: IcsRow) => {
    try {
      await navigator.clipboard.writeText(row.url);
      showToast({ title: "Lien copié", description: `Collez-le dans votre application de calendrier (${row.label}).`, tone: "success" });
    } catch {
      showToast({ title: "Copie impossible", description: "Sélectionnez le lien dans le champ et copiez-le à la main.", tone: "warning" });
    }
  };

  const regenerate = (row: IcsRow) =>
    start(async () => {
      const res = await regenerateIcsTokenAction(row.kind, row.id);
      showToast({ title: res.ok ? "Nouveau lien créé" : "Action impossible", description: res.message, tone: res.ok ? "success" : "danger" }, 9000);
      router.refresh();
    });

  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const key = `${row.kind}-${row.id}`;
        return (
          <li key={key} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
            <TextField label={row.label} value={row.url} isReadOnly description="Adresse secrète : toute personne qui la connaît voit ce calendrier." />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onPress={() => copy(row)}>
                <Copy aria-hidden /> Copier le lien
              </Button>
              <Button variant="secondary" isDisabled={pending} onPress={() => setConfirm(key)}>
                <RefreshCcw aria-hidden /> Créer un nouveau lien
              </Button>
            </div>
            <ConfirmDialog
              isOpen={confirm === key}
              onOpenChange={(o) => !o && setConfirm(null)}
              title="Créer un nouveau lien ?"
              description={`L’ancien lien de « ${row.label} » cessera de fonctionner immédiatement. Les calendriers déjà abonnés devront être mis à jour avec le nouveau lien.`}
              confirmLabel="Créer le nouveau lien"
              onConfirm={() => regenerate(row)}
            />
          </li>
        );
      })}
    </ul>
  );
}
