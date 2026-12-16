"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmDialog, Dialog, DialogTrigger, Select, TextField, showToast } from "@/ui";
import { saveItemAction, setItemStatusAction, updateIncidentAction } from "./actions";
import { CONDITION_LABELS } from "./states";

export interface ItemFormValue {
  id?: string;
  categoryId: string;
  label: string;
  inventoryNumber: string;
  note: string;
  accessories: string;
  condition: string;
}

export function ItemFormButton({
  categories,
  value,
  triggerLabel,
  ariaLabel,
  variant = "secondary",
}: {
  categories: { id: string; label: string }[];
  value?: ItemFormValue;
  triggerLabel: string;
  ariaLabel?: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [v, setV] = useState<ItemFormValue>(value ?? { categoryId: categories[0]?.id ?? "", label: "", inventoryNumber: "", note: "", accessories: "", condition: "BON" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<ItemFormValue>) => setV((s) => ({ ...s, ...p }));
  return (
    <DialogTrigger>
      <Button variant={variant} aria-label={ariaLabel}>
        {triggerLabel}
      </Button>
      <Dialog title={v.id ? "Modifier l’exemplaire" : "Ajouter un exemplaire"} description="La désignation doit permettre de reconnaître le matériel sans ambiguïté, par exemple « Objectif 24-70 mm f/2,8 »." size="lg">
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await saveItemAction(v);
                if (r.ok) {
                  showToast({ title: v.id ? "Exemplaire modifié" : "Exemplaire ajouté", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            <Select label="Famille" options={categories} selectedKey={v.categoryId} onSelectionChange={(k) => set({ categoryId: String(k) })} isRequired />
            <TextField label="Désignation" value={v.label} onChange={(x) => set({ label: x })} isRequired />
            <TextField label="Référence interne" value={v.inventoryNumber} onChange={(x) => set({ inventoryNumber: x })} isRequired />
            <TextField label="Caractéristique utile (facultatif)" value={v.note} onChange={(x) => set({ note: x })} description="Focale, capacité, monture, version…" />
            <TextField label="Accessoires fournis (facultatif)" value={v.accessories} onChange={(x) => set({ accessories: x })} description="Séparés par des virgules : batterie, chargeur, sacoche." />
            <Select label="État" options={Object.entries(CONDITION_LABELS).map(([id, label]) => ({ id, label }))} selectedKey={v.condition} onSelectionChange={(k) => set({ condition: String(k) })} />
            {error ? (
              <p role="alert" className="text-sm font-medium text-danger-fg">
                {error}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button type="submit" isDisabled={pending}>
                Enregistrer
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </DialogTrigger>
  );
}

export function ItemStatusButtons({ itemId, name, status }: { itemId: string; name: string; status: string }) {
  const router = useRouter();
  const [archive, setArchive] = useState(false);
  const [pending, start] = useTransition();
  function run(next: "DISPONIBLE" | "MAINTENANCE" | "RETIRE", okTitle: string) {
    start(async () => {
      const r = await setItemStatusAction(itemId, next);
      if (r.ok) {
        showToast({ title: okTitle, tone: "success" });
        router.refresh();
      } else showToast({ title: "Action impossible", description: r.error, tone: "danger" });
    });
  }
  return (
    <div className="flex flex-wrap gap-2">
      {status === "DISPONIBLE" ? (
        <Button variant="secondary" isDisabled={pending} aria-label={`Envoyer en maintenance : ${name}`} onPress={() => run("MAINTENANCE", "Exemplaire envoyé en maintenance")}>
          Envoyer en maintenance
        </Button>
      ) : null}
      {status === "MAINTENANCE" || status === "RETIRE" ? (
        <Button variant="secondary" isDisabled={pending} aria-label={`Remettre en service : ${name}`} onPress={() => run("DISPONIBLE", "Exemplaire remis en service")}>
          Remettre en service
        </Button>
      ) : null}
      {status !== "RETIRE" && status !== "SORTI" ? (
        <>
          <Button variant="secondary" isDisabled={pending} aria-label={`Archiver : ${name}`} onPress={() => setArchive(true)}>
            Archiver
          </Button>
          <ConfirmDialog
            isOpen={archive}
            onOpenChange={setArchive}
            title="Archiver cet exemplaire ?"
            description={`« ${name} » ne sera plus proposé à l’emprunt. Son historique est conservé : un exemplaire n’est jamais supprimé.`}
            confirmLabel="Archiver l’exemplaire"
            onConfirm={() => run("RETIRE", "Exemplaire archivé")}
          />
        </>
      ) : null}
    </div>
  );
}

export function IncidentStatusButtons({ incidentId, name, status }: { incidentId: string; name: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run(next: "EN_REPARATION" | "RESOLU" | "CLOS_SANS_SUITE", okTitle: string) {
    start(async () => {
      const r = await updateIncidentAction(incidentId, next);
      if (r.ok) {
        showToast({ title: okTitle, tone: "success" });
        router.refresh();
      } else showToast({ title: "Action impossible", description: r.error, tone: "danger" });
    });
  }
  return (
    <div className="flex flex-wrap gap-2">
      {status === "OUVERT" ? (
        <Button variant="secondary" isDisabled={pending} aria-label={`Prendre en charge la panne : ${name}`} onPress={() => run("EN_REPARATION", "Panne prise en charge")}>
          Prendre en charge
        </Button>
      ) : null}
      <Button variant="secondary" isDisabled={pending} aria-label={`Clore la panne comme réparée : ${name}`} onPress={() => run("RESOLU", "Panne close, exemplaire remis en service")}>
        Réparée
      </Button>
      <Button variant="ghost" isDisabled={pending} aria-label={`Clore la panne sans suite : ${name}`} onPress={() => run("CLOS_SANS_SUITE", "Panne close sans suite")}>
        Clore sans suite
      </Button>
    </div>
  );
}
