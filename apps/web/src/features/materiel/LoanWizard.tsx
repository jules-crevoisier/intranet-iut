"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, CircleAlert, PackageCheck, X } from "lucide-react";
import { Button, Checkbox, IconButton, Link, LinkButton, Select, StatusBadge, TextArea, buttonClasses } from "@/ui";
import { createLoanAction } from "./actions";
import type { WizardData } from "./data";
import { PROJECT_KINDS, validateProject } from "./project";
import { companionViolations, dayTimeOptions, isFree, itemType, ruleFacts, ruleSummary, validateRequest, windowsSummary, type CategoryRule } from "./rules";
import { FamilyVisual } from "./FamilyVisual";
import { CONDITION_LABELS, loanCode } from "./states";
import { addDaysKey, dateKeyToUtc, formatDateTime, formatDayFromKey, minutesLabel, zonedParts } from "./tz";

const TZ = "Europe/Paris";
const STEP_TITLES = ["Matériel et dates", "Vérifier et envoyer"] as const;

function partsOf(iso: string | undefined) {
  if (!iso) return { key: "", min: null as number | null };
  const p = zonedParts(new Date(iso), TZ);
  return { key: p.dateKey, min: p.minutes };
}

interface Suggestion {
  start: string;
  end: string;
}

export function LoanWizard({ data }: { data: WizardData }) {
  const router = useRouter();
  const now = useMemo(() => new Date(data.nowIso), [data.nowIso]);
  const todayKey = zonedParts(now, TZ).dateKey;

  const presetStart = partsOf(data.preset?.start);
  const presetEnd = partsOf(data.preset?.end);
  const [step, setStep] = useState<1 | 2 | 4>(1);
  const [startKey, setStartKey] = useState(presetStart.key);
  const [startMin, setStartMin] = useState<number | null>(presetStart.min);
  const [endKey, setEndKey] = useState(presetEnd.key);
  const [endMin, setEndMin] = useState<number | null>(presetEnd.min);
  const [selected, setSelected] = useState<string[]>(data.preselectedItemIds);
  const [projectKind, setProjectKind] = useState<string>(data.need ? "COURS" : "");
  const [motif, setMotif] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [projectAttempted, setProjectAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverMessages, setServerMessages] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [overdueLoanId, setOverdueLoanId] = useState<string | null>(data.overdueLoanId);
  const [created, setCreated] = useState<{ loanId: string; status: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const items = useMemo(() => data.categories.flatMap((c) => c.items.map((i) => ({ ...i, category: c }))), [data.categories]);
  const selectedItems = items.filter((i) => selected.includes(i.id));
  const selectedRules: CategoryRule[] = [...new Map(selectedItems.map((i) => [i.category.id, i.category.rule])).values()];
  const optionRules = selectedRules.length > 0 ? selectedRules : data.categories.map((c) => c.rule);
  // Sans matériel choisi, on propose les créneaux d'au moins une famille (l'intersection de toutes serait vide).
  const optionMode = selectedRules.length > 0 ? "all" : "any";
  const counts: Record<string, number> = {};
  const typeCounts: Record<string, Record<string, number>> = {};
  for (const i of selectedItems) {
    counts[i.category.id] = (counts[i.category.id] ?? 0) + 1;
    const t = itemType(i.label);
    const perCat = (typeCounts[i.category.id] ??= {});
    perCat[t] = (perCat[t] ?? 0) + 1;
  }
  const places = [...new Map(selectedItems.map((i) => [i.category.place.label, i.category.place])).values()];

  // La durée maximale s'applique dès le choix des dates : la plus courte des familles choisies fait la limite.
  const maxHours = selectedRules.length > 0 ? Math.min(...selectedRules.map((r) => r.maxDurationHours)) : null;
  const maxDays = Math.ceil(Math.max(24, ...optionRules.map((r) => r.maxDurationHours)) / 24);
  const startDays = (() => {
    const out: { id: string; label: string }[] = [];
    for (let i = 0; i < 75; i++) {
      const key = addDaysKey(todayKey, i);
      if (dayTimeOptions(key, optionRules, data.closures, TZ, "start", optionMode).length > 0) out.push({ id: key, label: formatDayFromKey(key, TZ) });
    }
    return out;
  })();
  const endDays = (() => {
    if (!startKey) return [];
    const out: { id: string; label: string }[] = [];
    for (let i = 0; i <= maxDays + 1; i++) {
      const key = addDaysKey(startKey, i);
      const times = dayTimeOptions(key, optionRules, data.closures, TZ, "end", optionMode).filter(
        (m) => maxHours === null || !startMin || (dateKeyToUtc(key, m, TZ).getTime() - dateKeyToUtc(startKey, startMin, TZ).getTime()) / 3_600_000 <= maxHours + 1e-9,
      );
      if (times.length > 0) out.push({ id: key, label: formatDayFromKey(key, TZ) });
    }
    return out;
  })();

  const startTimes = startKey ? dayTimeOptions(startKey, optionRules, data.closures, TZ, "start", optionMode) : [];
  const startForLimit = startKey && startMin !== null && startTimes.includes(startMin) ? dateKeyToUtc(startKey, startMin, TZ) : null;
  const endTimes = (endKey ? dayTimeOptions(endKey, optionRules, data.closures, TZ, "end", optionMode) : []).filter(
    (m) => maxHours === null || !startForLimit || (dateKeyToUtc(endKey!, m, TZ).getTime() - startForLimit.getTime()) / 3_600_000 <= maxHours + 1e-9,
  );
  const startTimeValue = startMin !== null && startTimes.includes(startMin) ? startMin : null;
  const endTimeValue = endMin !== null && endTimes.includes(endMin) ? endMin : null;

  const start = startKey && startTimeValue !== null ? dateKeyToUtc(startKey, startTimeValue, TZ) : null;
  const end = endKey && endTimeValue !== null ? dateKeyToUtc(endKey, endTimeValue, TZ) : null;

  const placeViolations = places.length > 1 ? [{ code: "place", message: `Ces familles se retirent à des endroits différents (${places.map((p) => p.label).join(" ; ")}) : faites un emprunt par lieu.` }] : [];
  const violations = [
    ...(start && end && selectedItems.length > 0
      ? validateRequest({ start, end, now, rules: selectedRules, counts, typeCounts, closures: data.closures, tz: TZ })
      : []),
    ...(selectedItems.length > 0 ? placeViolations : []),
    ...companionViolations([...new Set(selectedItems.map((i) => i.category.id))], data.categories),
  ];
  // Retour au plus tard, affiché dès que le retrait est fixé.
  const latestReturn = startForLimit && maxHours !== null ? new Date(startForLimit.getTime() + maxHours * 3_600_000) : null;

  function itemState(id: string, category: WizardData["categories"][number]) {
    const item = items.find((i) => i.id === id)!;
    const isSel = selected.includes(id);
    if (isSel) return { disabled: false, reason: "" };
    if (start && end) {
      const busy = item.busy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
      if (!isFree(busy, { start, end })) return { disabled: true, reason: "Déjà pris sur ce créneau." };
    }
    if ((counts[category.id] ?? 0) >= category.rule.maxItemsPerLoan) {
      return { disabled: true, reason: `Limite atteinte (${category.rule.maxItemsPerLoan} au plus pour cette famille).` };
    }
    const limit = category.rule.maxItemsPerType;
    if (limit !== null && (typeCounts[category.id]?.[itemType(item.label)] ?? 0) >= limit) {
      return { disabled: true, reason: `Limite atteinte (${limit} « ${itemType(item.label)} » au plus par emprunt).` };
    }
    return { disabled: false, reason: "" };
  }

  function toggle(id: string, on: boolean) {
    setSelected((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));
    setServerError(null);
  }

  function pickSuggestion(s: Suggestion) {
    const a = partsOf(s.start);
    const b = partsOf(s.end);
    setStartKey(a.key);
    setStartMin(a.min);
    setEndKey(b.key);
    setEndMin(b.min);
    setSuggestions([]);
    setServerError(null);
    setStep(1);
  }

  function goStep2() {
    setAttempted(true);
    if (!start || !end || selected.length === 0 || violations.length > 0) return;
    setStep(2);
  }


  function submit() {
    if (!start || !end) return;
    setProjectAttempted(true);
    if (validateProject(projectKind, motif)) return;
    setServerError(null);
    setServerMessages([]);
    startTransition(async () => {
      const res = await createLoanAction({
        itemIds: selected,
        start: start.toISOString(),
        end: end.toISOString(),
        projectKind,
        motif,
        needId: data.need?.id ?? "",
      });
      if (res.ok) {
        setCreated({ loanId: res.loanId, status: res.status });
        setStep(4);
        router.refresh();
        return;
      }
      setServerError(res.error);
      setServerMessages(res.messages ?? []);
      setSuggestions(res.suggestions ?? []);
      if (res.code === "overdue" && res.loanId) setOverdueLoanId(res.loanId);
      setStep(1);
      setAttempted(true);
    });
  }

  const projectError = projectAttempted ? validateProject(projectKind, motif) : null;
  const accessories = [...new Set(selectedItems.flatMap((i) => i.accessories))];

  if (data.categories.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-surface p-5 text-fg-muted">
        Aucun matériel n’est ouvert à l’emprunt pour votre département pour le moment.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {step < 4 ? (
        <div className="flex flex-col gap-1">
          <p aria-live="polite" className="text-sm font-medium text-fg-muted">
            Étape {step} sur 2
          </p>
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">
            {STEP_TITLES[step - 1]}
          </h2>
        </div>
      ) : null}

      {overdueLoanId && step < 4 ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-border bg-danger-soft p-4 text-danger-fg">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p>
            Vous avez un emprunt en retard : aucune nouvelle demande n’est possible tant qu’il n’est pas rendu.{" "}
            <Link href={`/materiel/emprunts/${overdueLoanId}`}>Voir l’emprunt en retard</Link>
          </p>
        </div>
      ) : null}

      {data.need && step < 4 ? (
        <div className="rounded-lg border border-border bg-accent-soft p-4 text-accent-soft-fg">
          <p className="font-medium">Besoin de cours : {data.need.label}</p>
          <p className="text-sm">
            {data.need.quantity} par étudiant, à emprunter avant le {formatDateTime(new Date(data.need.deadline), TZ)}. Séance le{" "}
            {formatDateTime(new Date(data.need.sessionStart), TZ)}. Le créneau proposé précède la séance.
            {data.need.instruction ? ` Consigne : ${data.need.instruction}` : ""}
          </p>
        </div>
      ) : null}

      {serverError && step === 1 ? (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-border bg-danger-soft p-4 text-danger-fg">
          <p className="flex items-start gap-2 font-medium">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {serverError}
          </p>
          {serverMessages.length > 1 ? (
            <ul className="list-disc pl-9 text-sm">
              {serverMessages.slice(1).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : null}
          {suggestions.length > 0 ? (
            <div className="flex flex-col gap-2 pl-7">
              <p className="text-sm">Créneaux libres les plus proches pour la même durée :</p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <Button key={s.start} variant="secondary" onPress={() => pickSuggestion(s)}>
                    {formatDateTime(new Date(s.start), TZ)}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 1 ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="flex flex-col gap-4">
            {data.categories.map((c) => {
              const companions = c.companionCategoryIds.map((x) => data.categories.find((o) => o.id === x)?.name).filter(Boolean) as string[];
              return (
                <fieldset key={c.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:p-5">
                  <legend className="sr-only">{c.name}</legend>
                  <div className="flex items-start gap-3">
                    <FamilyVisual name={c.name} photoUrl={c.photoUrl} size="sm" />
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <p aria-hidden className="text-base font-semibold">
                        {c.name}
                      </p>
                      <ul aria-label={`Règles : ${c.name}`} className="flex flex-wrap gap-1.5">
                        {ruleFacts(c.rule).map((f) => (
                          <li key={f} className="rounded-md bg-chip px-2 py-0.5 text-sm">
                            {f}
                          </li>
                        ))}
                        {companions.length ? <li className="rounded-md bg-warning-soft px-2 py-0.5 text-sm text-warning-fg">avec : {companions.join(", ").toLowerCase()}</li> : null}
                      </ul>
                      <p className="text-sm text-fg-muted">
                        Retrait {windowsSummary(c.rule.windows)}. {c.place.label}.
                      </p>
                    </div>
                  </div>
                  <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {c.items.map((i) => {
                      const st = itemState(i.id, c);
                      const detail = [`réf. ${i.inventoryNumber}`, CONDITION_LABELS[i.condition] ?? i.condition, i.accessories.length ? `avec ${i.accessories.join(", ")}` : "", i.note].filter(Boolean).join(" · ");
                      return (
                        <li key={i.id}>
                          <Checkbox isSelected={selected.includes(i.id)} isDisabled={st.disabled} onChange={(on) => toggle(i.id, on)} description={st.reason ? `${detail}. ${st.reason}` : detail}>
                            {i.label}
                          </Checkbox>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              );
            })}
          </div>

          <aside aria-labelledby="ma-demande" className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
            <h3 id="ma-demande" className="text-lg font-semibold">
              Ma demande
            </h3>
            {selectedItems.length === 0 ? (
              <p className="text-fg-muted">Cochez le matériel voulu dans la liste.</p>
            ) : (
              <ul aria-label="Matériel choisi" className="flex flex-col gap-1">
                {selectedItems.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 rounded-md bg-surface-muted py-1 pl-3 pr-1">
                    <span className="min-w-0 truncate">{i.label}</span>
                    <IconButton label={`Retirer ${i.label}`} icon={<X aria-hidden />} onPress={() => toggle(i.id, false)} />
                  </li>
                ))}
              </ul>
            )}
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 font-semibold">Retrait</legend>
              <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                <Select
                  label="Jour"
                  placeholder="Choisir"
                  options={startDays}
                  selectedKey={startKey || null}
                  onSelectionChange={(k) => {
                    const key = String(k);
                    setStartKey(key);
                    if (endKey && endKey < key) setEndKey(key);
                  }}
                  isRequired
                />
                <Select
                  label="Heure"
                  placeholder="–"
                  options={startTimes.map((m) => ({ id: String(m), label: minutesLabel(m) }))}
                  selectedKey={startTimeValue === null ? null : String(startTimeValue)}
                  onSelectionChange={(k) => setStartMin(Number(k))}
                  isDisabled={!startKey}
                  isRequired
                />
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 font-semibold">Retour</legend>
              {latestReturn ? (
                <p className="rounded-md bg-accent-soft px-3 py-2 text-sm text-accent-soft-fg">
                  Au plus tard le <strong>{formatDateTime(latestReturn, TZ)}</strong> : les créneaux au-delà ne sont pas proposés.
                </p>
              ) : null}
              <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                <Select label="Jour" placeholder="Choisir" options={endDays} selectedKey={endKey || null} onSelectionChange={(k) => setEndKey(String(k))} isDisabled={!startKey} isRequired />
                <Select
                  label="Heure"
                  placeholder="–"
                  options={endTimes.map((m) => ({ id: String(m), label: minutesLabel(m) }))}
                  selectedKey={endTimeValue === null ? null : String(endTimeValue)}
                  onSelectionChange={(k) => setEndMin(Number(k))}
                  isDisabled={!endKey}
                  isRequired
                />
              </div>
            </fieldset>

            <div aria-live="polite" className="flex flex-col gap-2">
              {selectedItems.length > 0 && startDays.length === 0 ? <p className="font-medium text-danger-fg">Ces familles n’ont aucun créneau de retrait commun : faites un emprunt par famille.</p> : null}
              {attempted && selected.length === 0 ? <p className="font-medium text-danger-fg">Choisissez au moins un matériel.</p> : null}
              {attempted && (!start || !end) ? <p className="font-medium text-danger-fg">Renseignez le jour et l’heure de retrait et de retour.</p> : null}
              {violations.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {violations.map((v) => (
                    <li key={v.message} className="flex items-start gap-2 text-danger-fg">
                      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                      <span>{v.message}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <Button onPress={goStep2} isDisabled={!!overdueLoanId}>
              Vérifier ma demande
            </Button>
          </aside>
        </div>
      ) : null}

      {step === 2 && start && end ? (
        <div className="flex max-w-2xl flex-col gap-6">
          <dl className="grid gap-x-6 gap-y-4 rounded-lg border border-border bg-surface p-5 sm:grid-cols-[10rem_1fr]">
            <dt className="font-medium text-fg-muted">Matériel</dt>
            <dd>
              <ul className="flex flex-col gap-1">
                {selectedItems.map((i) => (
                  <li key={i.id}>
                    {i.label} <span className="text-fg-muted">(réf. {i.inventoryNumber})</span>
                  </li>
                ))}
              </ul>
            </dd>
            <dt className="font-medium text-fg-muted">Retrait</dt>
            <dd>{formatDateTime(start, TZ, true)}</dd>
            <dt className="font-medium text-fg-muted">Retour</dt>
            <dd>{formatDateTime(end, TZ, true)}</dd>
            <dt className="font-medium text-fg-muted">Lieu</dt>
            <dd>{places.map((p) => p.label).join(" ; ")}</dd>
            <dt className="font-medium text-fg-muted">Accessoires inclus</dt>
            <dd>{accessories.length > 0 ? accessories.join(", ") : "Aucun accessoire déclaré."}</dd>
            <dt className="font-medium text-fg-muted">Règles</dt>
            <dd>
              <ul className="flex flex-col gap-1">
                {selectedRules.map((r) => (
                  <li key={r.categoryId}>
                    <span className="font-medium">{r.categoryName}</span> : {ruleSummary(r)}
                  </li>
                ))}
              </ul>
            </dd>
            <dt className="font-medium text-fg-muted">Validation</dt>
            <dd>
              {selectedRules.some((r) => r.requiresValidation)
                ? "Le gestionnaire examine la demande et vous répond par notification."
                : "Confirmation immédiate : aucune validation n’est requise."}
            </dd>
          </dl>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Pour quel projet ?"
              placeholder="Choisir"
              options={PROJECT_KINDS.map((k) => ({ id: k.id, label: k.label }))}
              selectedKey={projectKind || null}
              onSelectionChange={(k) => setProjectKind(String(k))}
              isRequired
              errorMessage={projectAttempted && !projectKind ? "Choisissez le projet concerné." : undefined}
              isInvalid={projectAttempted && !projectKind}
            />
            <TextArea
              label={projectKind === "ASSO" ? "Motif" : "Motif (facultatif)"}
              value={motif}
              onChange={setMotif}
              isRequired={projectKind === "ASSO"}
              maxLength={500}
              isInvalid={!!projectError && !!projectKind}
              errorMessage={projectKind && projectError ? projectError : undefined}
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variant="secondary" onPress={() => setStep(1)}>
              Modifier le matériel ou les dates
            </Button>
            <Button onPress={submit} isDisabled={pending}>
              {pending ? "Envoi en cours…" : "Envoyer la demande"}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 4 && created ? (
        <div className="flex max-w-xl flex-col gap-5 rounded-lg border border-border bg-surface p-6" role="status">
          <StatusBadge tone="success" className="w-fit">
            {created.status === "DEMANDE" ? "Demande envoyée" : "Emprunt confirmé"}
          </StatusBadge>
          <h2 className="text-xl font-semibold" ref={headingRef} tabIndex={-1}>
            {created.status === "DEMANDE" ? "Votre demande est enregistrée" : "Votre emprunt est confirmé"}
          </h2>
          <p className="text-fg-muted">
            Code de retrait à donner au comptoir : <strong className="font-mono text-lg tracking-wider text-fg">{loanCode(created.loanId)}</strong>
          </p>
          <p className="text-fg-muted">
            Retrait le {start ? formatDateTime(start, TZ, true) : ""}. {places.map((p) => p.label).join(" ; ")}.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <LinkButton href={`/materiel/emprunts/${created.loanId}`} variant="primary">
              <PackageCheck aria-hidden /> Voir l’emprunt
            </LinkButton>
            <a href={`/materiel/emprunts/${created.loanId}/ics`} download className={buttonClasses("secondary")}>
              <CalendarPlus aria-hidden /> Ajouter à mon agenda
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
