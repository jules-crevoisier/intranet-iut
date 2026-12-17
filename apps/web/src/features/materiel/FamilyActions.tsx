"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Checkbox, ConfirmDialog, Dialog, DialogTrigger, Select, TextField, showToast } from "@/ui";
import { deleteFamilyAction, saveFamilyAction } from "./actions";
import { BOOKING_UNIT_LABELS, type BookingUnit } from "./rules";

export interface FamilyFormValue {
  id?: string;
  name: string;
  description: string;
  pickupLocation: string;
  photoUrl: string;
  /** Familles avec lesquelles ces articles s'empruntent obligatoirement. */
  companionCategoryIds: string[];
  lent: boolean;
  maxDurationHours: string;
  minNoticeHours: string;
  maxItemsPerLoan: string;
  maxItemsPerType: string;
  bookingUnit: BookingUnit;
  requiresValidation: boolean;
  /** Une seule plage de retrait est modifiable ici ; plusieurs plages existantes sont conservées telles quelles. */
  windows: { weekdays: number[]; start: string; end: string } | "complexe";
}

const DAYS = [
  [1, "Lundi"],
  [2, "Mardi"],
  [3, "Mercredi"],
  [4, "Jeudi"],
  [5, "Vendredi"],
  [6, "Samedi"],
] as const;

const hhmm = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

export const emptyFamily: FamilyFormValue = {
  name: "",
  description: "",
  pickupLocation: "",
  photoUrl: "",
  companionCategoryIds: [],
  lent: true,
  maxDurationHours: "72",
  minNoticeHours: "24",
  maxItemsPerLoan: "5",
  maxItemsPerType: "",
  bookingUnit: "LIBRE",
  requiresValidation: true,
  windows: { weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" },
};

export function FamilyFormButton({ value, triggerLabel, ariaLabel, variant = "secondary", families = [] }: { value?: FamilyFormValue; triggerLabel: string; ariaLabel?: string; variant?: "primary" | "secondary"; families?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState<FamilyFormValue>(value ?? emptyFamily);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<FamilyFormValue>) => setV((s) => ({ ...s, ...p }));
  const w = v.windows === "complexe" ? null : v.windows;
  return (
    <DialogTrigger>
      <Button variant={variant} aria-label={ariaLabel}>
        {!v.id ? <Plus aria-hidden /> : null}
        {triggerLabel}
      </Button>
      <Dialog title={v.id ? "Modifier la famille" : "Ajouter une famille"} description="Une famille regroupe des exemplaires qui se prêtent aux mêmes conditions." size="lg">
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              start(async () => {
                const r = await saveFamilyAction({
                  ...v,
                  windows: w ? { weekdays: w.weekdays, start: hhmm(w.start), end: hhmm(w.end) } : undefined,
                });
                if (r.ok) {
                  showToast({ title: v.id ? "Famille modifiée" : "Famille ajoutée", tone: "success" });
                  close();
                  router.refresh();
                } else setError(r.error);
              });
            }}
          >
            <TextField label="Nom de la famille" value={v.name} onChange={(x) => set({ name: x })} isRequired description="Par exemple « Caméras », « Trépieds », « Micros »." />
            <TextField label="Description (facultatif)" value={v.description} onChange={(x) => set({ description: x })} />
            <TextField label="Lieu de retrait (facultatif)" value={v.pickupLocation} onChange={(x) => set({ pickupLocation: x })} description="Salle, armoire, bureau du gestionnaire…" />
            <TextField label="Photo (adresse https, facultatif)" type="url" value={v.photoUrl} onChange={(x) => set({ photoUrl: x })} description="Affichée aux emprunteurs pour reconnaître le matériel." />
            {families.filter((f) => f.id !== v.id).length > 0 ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="font-medium">S’emprunte seulement avec (facultatif)</legend>
                <p className="text-sm text-fg-muted">Pour des accessoires : une batterie ne part qu’avec une caméra. Rien de coché : empruntable seul.</p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {families
                    .filter((f) => f.id !== v.id)
                    .map((f) => (
                      <Checkbox
                        key={f.id}
                        isSelected={v.companionCategoryIds.includes(f.id)}
                        onChange={(on) => set({ companionCategoryIds: on ? [...v.companionCategoryIds, f.id] : v.companionCategoryIds.filter((x) => x !== f.id) })}
                      >
                        {f.name}
                      </Checkbox>
                    ))}
                </div>
              </fieldset>
            ) : null}
            <Checkbox isSelected={v.lent} onChange={(x) => set({ lent: x })} description="Décochée, la famille reste visible à l’inventaire mais ne peut pas être empruntée.">
              Ouverte au prêt
            </Checkbox>
            {v.lent ? (
              <fieldset className="flex flex-col gap-4 rounded-lg border border-border p-4">
                <legend className="px-1 font-medium">Règle de prêt</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Durée maximale (heures)" type="number" inputMode="numeric" value={v.maxDurationHours} onChange={(x) => set({ maxDurationHours: x })} isRequired />
                  <TextField label="Délai de prévenance (heures)" type="number" inputMode="numeric" value={v.minNoticeHours} onChange={(x) => set({ minNoticeHours: x })} isRequired />
                  <TextField label="Éléments maximum par emprunt" type="number" inputMode="numeric" value={v.maxItemsPerLoan} onChange={(x) => set({ maxItemsPerLoan: x })} isRequired />
                  <TextField label="Plafond par type (facultatif)" type="number" inputMode="numeric" value={v.maxItemsPerType} onChange={(x) => set({ maxItemsPerType: x })} />
                </div>
                <Select
                  label="Unité de réservation"
                  options={(Object.keys(BOOKING_UNIT_LABELS) as BookingUnit[]).map((id) => ({ id, label: BOOKING_UNIT_LABELS[id] }))}
                  selectedKey={v.bookingUnit}
                  onSelectionChange={(k) => set({ bookingUnit: k as BookingUnit })}
                />
                <Checkbox isSelected={v.requiresValidation} onChange={(x) => set({ requiresValidation: x })}>
                  Chaque demande est validée par le gestionnaire
                </Checkbox>
                {w ? (
                  <fieldset className="flex flex-col gap-3">
                    <legend className="font-medium">Retrait et retour possibles</legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {DAYS.map(([d, label]) => (
                        <Checkbox key={d} isSelected={w.weekdays.includes(d)} onChange={(on) => set({ windows: { ...w, weekdays: on ? [...w.weekdays, d] : w.weekdays.filter((x) => x !== d) } })}>
                          {label}
                        </Checkbox>
                      ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField label="De" type="time" value={w.start} onChange={(x) => set({ windows: { ...w, start: x } })} isRequired />
                      <TextField label="À" type="time" value={w.end} onChange={(x) => set({ windows: { ...w, end: x } })} isRequired />
                    </div>
                  </fieldset>
                ) : (
                  <p className="text-sm text-fg-muted">Plusieurs plages de retrait sont définies pour cette famille : elles sont conservées telles quelles.</p>
                )}
              </fieldset>
            ) : null}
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

export function DeleteFamilyButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="secondary" isDisabled={pending} aria-label={`Supprimer la famille ${name}`} onPress={() => setOpen(true)}>
        Supprimer la famille
      </Button>
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title={`Supprimer la famille « ${name} » ?`}
        description="La famille et sa règle de prêt disparaissent. Seule une famille sans exemplaire peut être supprimée."
        confirmLabel="Supprimer la famille"
        destructive
        onConfirm={() =>
          start(async () => {
            const r = await deleteFamilyAction(id);
            if (r.ok) {
              showToast({ title: "Famille supprimée", tone: "success" });
              router.refresh();
            } else showToast({ title: "Action impossible", description: r.error, tone: "danger" });
          })
        }
      />
    </>
  );
}
