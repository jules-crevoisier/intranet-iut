"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Copy, RefreshCcw } from "lucide-react";
import { Button, ConfirmDialog, showToast, StatusBadge, TextField } from "@/ui";
import { regenerateIcsTokenAction, revokeIcsFeedAction } from "./actions";
import type { IcsKind } from "./ics-token";

export interface IcsRow {
  kind: IcsKind;
  id: string;
  label: string;
  url: string;
  /** Flux désactivé : aucun lien ne fonctionne tant qu'un nouveau n'est pas créé. */
  revoked: boolean;
}

/** Liste des flux ICS : copie du lien et régénération (l'ancien lien cesse de fonctionner). */
export function IcsLinks({ rows }: { rows: IcsRow[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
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

  const revoke = (row: IcsRow) =>
    start(async () => {
      const res = await revokeIcsFeedAction(row.kind, row.id);
      showToast({ title: res.ok ? "Flux désactivé" : "Action impossible", description: res.message, tone: res.ok ? "success" : "danger" }, 9000);
      router.refresh();
    });

  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const key = `${row.kind}-${row.id}`;
        return (
          <li key={key} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
            {row.revoked ? (
              <p className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="warning">Désactivé</StatusBadge>
                <span className="font-medium">{row.label}</span>
                <span className="text-fg-muted">Aucun lien ne fonctionne. Créez un nouveau lien pour réactiver ce calendrier.</span>
              </p>
            ) : (
              <TextField label={row.label} value={row.url} isReadOnly description="Adresse secrète : toute personne qui la connaît voit ce calendrier." />
            )}
            <div className="flex flex-wrap gap-2">
              {row.revoked ? null : (
                <Button variant="secondary" onPress={() => copy(row)}>
                  <Copy aria-hidden /> Copier le lien
                </Button>
              )}
              <Button variant="secondary" isDisabled={pending} onPress={() => setConfirm(key)}>
                <RefreshCcw aria-hidden /> {row.revoked ? "Créer un nouveau lien et réactiver" : "Créer un nouveau lien"}
              </Button>
              {row.revoked ? null : (
                <Button variant="ghost" isDisabled={pending} onPress={() => setConfirmRevoke(key)}>
                  <Ban aria-hidden /> Désactiver ce calendrier
                </Button>
              )}
            </div>
            <ConfirmDialog
              isOpen={confirm === key}
              onOpenChange={(o) => !o && setConfirm(null)}
              title="Créer un nouveau lien ?"
              description={`L’ancien lien de « ${row.label} » cessera de fonctionner immédiatement. Les calendriers déjà abonnés devront être mis à jour avec le nouveau lien.`}
              confirmLabel="Créer le nouveau lien"
              onConfirm={() => regenerate(row)}
            />
            <ConfirmDialog
              isOpen={confirmRevoke === key}
              onOpenChange={(o) => !o && setConfirmRevoke(null)}
              title="Désactiver ce calendrier ?"
              description={`Le lien de « ${row.label} » cessera de fonctionner immédiatement et aucun autre ne sera valide tant que vous n’en aurez pas créé un nouveau.`}
              confirmLabel="Désactiver le calendrier"
              onConfirm={() => revoke(row)}
            />
          </li>
        );
      })}
    </ul>
  );
}
