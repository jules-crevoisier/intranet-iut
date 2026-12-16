"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button, ConfirmDialog, Select, TextArea, TextField, showToast } from "@/ui";
import { declareNeedAction, remindStudentsAction, removeNeedAction } from "./actions";
import { feasibility } from "./needs";
import { addDaysKey, dateKeyToUtc, formatDateTime, formatDayFromKey, minutesLabel, zonedParts } from "./tz";
import { compter } from "@/lib/pluriel";

const TZ = "Europe/Paris";
const HOURS = Array.from({ length: 21 }, (_, i) => 8 * 60 + i * 30);

export interface NeedFormCategory {
  id: string;
  name: string;
  minNoticeHours: number;
  maxItemsPerLoan: number;
  operable: number;
}

export interface ExistingNeed {
  categoryId: string;
  quantity: number;
  deadline: string;
  instruction: string;
}

export function NeedForm({
  sessionId,
  sessionStartIso,
  nowIso,
  students,
  categories,
  existing,
}: {
  sessionId: string;
  sessionStartIso: string;
  nowIso: string;
  students: number;
  categories: NeedFormCategory[];
  existing: ExistingNeed[];
}) {
  const router = useRouter();
  const first = existing[0];
  const [categoryId, setCategoryId] = useState(first?.categoryId ?? "");
  const [quantity, setQuantity] = useState(String(first?.quantity ?? 1));
  const initial = first ? zonedParts(new Date(first.deadline), TZ) : null;
  const [dayKey, setDayKey] = useState(initial?.dateKey ?? "");
  const [minutes, setMinutes] = useState<number | null>(initial?.minutes ?? null);
  const [instruction, setInstruction] = useState(first?.instruction ?? "");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, start] = useTransition();

  const cat = categories.find((c) => c.id === categoryId);
  const now = new Date(nowIso);
  const latest = cat ? new Date(new Date(sessionStartIso).getTime() - cat.minNoticeHours * 3_600_000) : null;
  const days = (() => {
    if (!latest) return [];
    const todayKey = zonedParts(now, TZ).dateKey;
    const lastKey = zonedParts(latest, TZ).dateKey;
    const out: { id: string; label: string }[] = [];
    for (let i = 0; i < 120; i++) {
      const k = addDaysKey(todayKey, i);
      if (k > lastKey) break;
      out.push({ id: k, label: formatDayFromKey(k, TZ) });
    }
    return out;
  })();
  const times = HOURS.filter((m) => {
    if (!dayKey || !latest) return true;
    const t = dateKeyToUtc(dayKey, m, TZ);
    return t <= latest && t > now;
  });
  const timeValue = minutes !== null && times.includes(minutes) ? minutes : null;
  const qty = Number(quantity);
  const qtyValid = Number.isInteger(qty) && qty >= 1 && qty <= 20;
  const f = cat && qtyValid ? feasibility(cat.operable, students, qty) : null;
  const deadline = dayKey && timeValue !== null ? dateKeyToUtc(dayKey, timeValue, TZ) : null;

  function submit() {
    setTried(true);
    setError(null);
    if (!cat || !qtyValid || !deadline) return;
    start(async () => {
      const r = await declareNeedAction({ sessionId, categoryId, quantity: qty, deadline: deadline.toISOString(), instruction });
      if (r.ok) {
        setWarning(r.warning);
        showToast({
          title: "Besoin enregistré",
          description: r.warning ?? "Les étudiants du groupe sont prévenus.",
          tone: r.warning ? "warning" : "success",
        });
        router.refresh();
      } else setError(r.error);
    });
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Select
        label="Famille de matériel"
        placeholder="Choisir une famille"
        options={categories.map((c) => ({ id: c.id, label: c.name }))}
        selectedKey={categoryId || null}
        onSelectionChange={(k) => setCategoryId(String(k))}
        isRequired
        isInvalid={tried && !cat}
        errorMessage={tried && !cat ? "Choisissez une famille." : undefined}
      />
      <TextField
        label="Quantité par étudiant"
        type="number"
        inputMode="numeric"
        value={quantity}
        onChange={setQuantity}
        isRequired
        isInvalid={tried && !qtyValid}
        errorMessage={tried && !qtyValid ? "Indiquez un entier entre 1 et 20." : undefined}
        description={cat ? `La règle de la famille autorise ${compter(cat.maxItemsPerLoan, "élément")} au plus par emprunt.` : undefined}
      />
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-medium">Date limite d’emprunt</legend>
        <Select
          label="Jour"
          placeholder="Choisir un jour"
          options={days}
          selectedKey={dayKey || null}
          onSelectionChange={(k) => setDayKey(String(k))}
          isDisabled={!cat}
          isRequired
          isInvalid={tried && !dayKey}
          errorMessage={tried && !dayKey ? "Choisissez un jour." : undefined}
          description={latest ? `Au plus tard le ${formatDateTime(latest, TZ)} (délai minimum de la famille avant la séance).` : "Choisissez d’abord la famille."}
        />
        <Select
          label="Heure"
          placeholder="Choisir une heure"
          options={times.map((m) => ({ id: String(m), label: minutesLabel(m) }))}
          selectedKey={timeValue === null ? null : String(timeValue)}
          onSelectionChange={(k) => setMinutes(Number(k))}
          isDisabled={!dayKey}
          isRequired
          isInvalid={tried && !!dayKey && timeValue === null}
          errorMessage={tried && !!dayKey && timeValue === null ? "Choisissez une heure." : undefined}
        />
      </fieldset>
      <TextArea label="Consigne pour les étudiants (facultatif)" value={instruction} onChange={setInstruction} rows={3} />

      {f ? (
        <p className="flex items-start gap-2" aria-live="polite">
          {f.enough ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success-fg" /> : <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning-fg" />}
          <span>
            Stock suffisant pour {students} étudiant{students > 1 ? "s" : ""} : {f.enough ? "oui" : "non"}, {f.available} exemplaire{f.available > 1 ? "s" : ""} en service pour {f.required} demandé{f.required > 1 ? "s" : ""}.
            {!f.enough ? " L’enregistrement reste possible : le gestionnaire sera prévenu pour un renfort de stock ou un tour de rôle." : ""}
          </span>
        </p>
      ) : null}
      {warning ? <p role="status" className="font-medium text-warning-fg">{warning}</p> : null}
      {error ? (
        <p role="alert" className="font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" isDisabled={pending}>
          {existing.length > 0 ? "Enregistrer le besoin" : "Déclarer le besoin"}
        </Button>
      </div>
    </form>
  );
}

export function NeedRowActions({ needId, label, withRemind = true }: { needId: string; label: string; withRemind?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {withRemind ? (
        <Button
          variant="secondary"
          isDisabled={pending}
          aria-label={`Relancer les étudiants sans emprunt : ${label}`}
          onPress={() =>
            start(async () => {
              const r = await remindStudentsAction(needId);
              if (r.ok) {
                showToast({ title: r.reminded > 0 ? `${compter(r.reminded, "étudiant relancé", "étudiants relancés")}` : "Tout le monde a déjà emprunté", tone: "success" });
                router.refresh();
              } else showToast({ title: "Relance impossible", description: r.error, tone: "danger" });
            })
          }
        >
          Relancer les étudiants
        </Button>
      ) : null}
      <Button variant="secondary" aria-label={`Retirer le besoin : ${label}`} onPress={() => setOpen(true)}>
        Retirer le besoin
      </Button>
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title="Retirer ce besoin ?"
        description={`Les étudiants ne verront plus « ${label} » sur leur séance. Les emprunts déjà demandés ne sont pas annulés.`}
        confirmLabel="Retirer le besoin"
        onConfirm={() =>
          start(async () => {
            const r = await removeNeedAction(needId);
            if (r.ok) {
              showToast({ title: "Besoin retiré", tone: "success" });
              router.refresh();
            } else showToast({ title: "Action impossible", description: r.error, tone: "danger" });
          })
        }
      />
    </div>
  );
}
