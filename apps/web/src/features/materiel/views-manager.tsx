import Link from "next/link";
import { CircleAlert, PackageOpen } from "lucide-react";
import { getContext } from "@/server/context";
import { Button, EmptyState, Link as UiLink, SectionNav, StatusBadge, TextField, cn } from "@/ui";
import { isManager } from "./access";
import { findLoanByCode, getInventory, getPlanning, getQueue, TZ } from "./data";
import { DeleteFamilyButton, FamilyFormButton, type FamilyFormValue } from "./FamilyActions";
import { IncidentStatusButtons, ItemFormButton, ItemStatusButtons } from "./InventoryActions";
import { SendRemindersButton, HandOutButton, RefuseLoanButton, ReportIncidentButton, ReturnButton, ValidateLoanButton } from "./LoanActions";
import { describeProject } from "./project";
import { ruleSummary, windowsSummary } from "./rules";
import { LoanStateBadge, PageFrame, Period, PlaceText, Restricted, SimpleTable, cellClass, fullName } from "./shared";
import { CONDITION_LABELS, INCIDENT_KIND_LABELS, INCIDENT_STATUS_LABELS, ITEM_STATUS_LABELS, conditionTone, loanCode } from "./states";
import { formatDateTime } from "./tz";

type SP = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

type QueueLoan = Awaited<ReturnType<typeof getQueue>>["toValidate"][number];

const TABS = [
  { id: "valider", label: "À valider" },
  { id: "remettre", label: "À remettre aujourd’hui" },
  { id: "retours", label: "Retours attendus" },
  { id: "retard", label: "En retard" },
  { id: "pannes", label: "Pannes" },
] as const;

function loanName(l: QueueLoan) {
  return l.items.map((i) => i.item.label).join(", ");
}

function counterItems(l: QueueLoan) {
  return l.items.map((i) => ({ id: i.itemId, name: `${i.item.label} (réf. ${i.item.inventoryNumber})`, accessories: i.item.accessories }));
}

function LoanCells({ l }: { l: QueueLoan }) {
  return (
    <>
      <th scope="row" className={cn(cellClass, "font-medium")}>
        <Link href={`/materiel/emprunts/${l.id}`} className="rounded-sm underline-offset-[3px] hover:underline">
          {loanName(l)}
        </Link>
        <span className="block text-sm font-normal text-fg-muted">Code {loanCode(l.id)}</span>
      </th>
      <td className={cellClass}>{fullName(l.borrower)}</td>
      <td className={cellClass}>
        <Period start={l.plannedStart} end={l.plannedEnd} />
        <span className="block text-sm text-fg-muted">{describeProject(l.projectKind, l.projectReason)}</span>
      </td>
    </>
  );
}

function NothingToDo({ text }: { text: string }) {
  return <EmptyState icon={PackageOpen} headingLevel={3} title="Rien à traiter" description={text} />;
}

export async function QueueView({ searchParams }: { searchParams: SP }) {
  const ctx = await getContext();
  if (!isManager(ctx)) {
    return (
      <PageFrame title="File des demandes">
        <Restricted message="La file des demandes est réservée au gestionnaire du matériel." />
      </PageFrame>
    );
  }
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === first(sp.onglet))?.id ?? "valider";
  const code = first(sp.code).slice(0, 20);
  const q = await getQueue(ctx);
  const found = code ? await findLoanByCode(ctx, code) : null;
  const counts: Record<string, number> = {
    valider: q.toValidate.length,
    remettre: q.toHandOut.length,
    retours: q.expectedReturns.length,
    retard: q.late.length,
    pannes: q.incidents.length,
  };
  const returns = tab === "retours" ? q.expectedReturns : q.late;

  return (
    <PageFrame title="File des demandes" actions={<SendRemindersButton />} description="Ce qui attend le gestionnaire : demandes à valider, sorties et retours du jour, retards et pannes, triés par échéance.">
      <form method="get" role="search" aria-label="Retrouver un emprunt par son code" className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="onglet" value={tab} />
        <TextField label="Retrouver un emprunt par son code de retrait" name="code" defaultValue={code} placeholder="Code à 8 caractères" className="sm:max-w-sm" />
        <Button type="submit" variant="secondary">
          Rechercher
        </Button>
      </form>
      {code ? (
        found ? (
          <p role="status" className="rounded-lg border border-border bg-accent-soft p-4 text-accent-soft-fg">
            Emprunt trouvé : <UiLink href={`/materiel/emprunts/${found.id}`}>{found.items.map((i) => i.item.label).join(", ")}</UiLink> ({fullName(found.borrower)}).
          </p>
        ) : (
          <p role="alert" className="font-medium text-danger-fg">
            Aucun emprunt ne correspond à ce code.
          </p>
        )
      ) : null}

      <SectionNav
        label="Sections de la file"
        items={TABS.map((t) => ({ href: `/materiel/gestion?onglet=${t.id}`, label: `${t.label} (${counts[t.id]})`, current: t.id === tab }))}
      />

      {tab === "valider" ? (
        <section aria-labelledby="t-valider">
          <h2 id="t-valider" className="sr-only">
            Demandes à valider
          </h2>
          {q.toValidate.length === 0 ? (
            <NothingToDo text="Aucune demande n’attend de validation." />
          ) : (
            <SimpleTable caption="Demandes de matériel à valider" headers={["Matériel", "Emprunteur", "Créneau et projet", "Arbitrage", "Décision"]}>
              {q.toValidate.map((l) => {
                const conflicts = q.conflicts.get(l.id) ?? [];
                return (
                  <tr key={l.id}>
                    <LoanCells l={l} />
                    <td className={cellClass}>
                      {conflicts.length > 0 ? (
                        <span className="flex items-start gap-2 text-warning-fg">
                          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                          <span>
                            Conflit : {conflicts.length} autre{conflicts.length > 1 ? "s" : ""} demande{conflicts.length > 1 ? "s" : ""} sur le même exemplaire.{" "}
                            {conflicts.map((c, i) => (
                              <UiLink key={c} href={`/materiel/emprunts/${c}`} aria-label={`Voir la demande en conflit numéro ${i + 1}`}>
                                Voir
                              </UiLink>
                            ))}
                          </span>
                        </span>
                      ) : (
                        <span className="text-fg-muted">Aucun conflit</span>
                      )}
                    </td>
                    <td className={cellClass}>
                      <div className="flex flex-wrap gap-2">
                        <ValidateLoanButton loanId={l.id} name={loanName(l)} />
                        <RefuseLoanButton loanId={l.id} name={loanName(l)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </section>
      ) : null}

      {tab === "remettre" ? (
        <section aria-labelledby="t-remettre" className="flex flex-col gap-6">
          <h2 id="t-remettre" className="sr-only">
            Sorties à effectuer aujourd’hui
          </h2>
          {q.toHandOut.length === 0 ? (
            <NothingToDo text="Aucune remise n’est prévue aujourd’hui." />
          ) : (
            <SimpleTable caption="Matériel à remettre aujourd’hui" headers={["Matériel", "Emprunteur", "Créneau et projet", "Remise"]}>
              {q.toHandOut.map((l) => (
                <tr key={l.id}>
                  <LoanCells l={l} />
                  <td className={cellClass}>
                    <HandOutButton loanId={l.id} name={loanName(l)} items={counterItems(l)} />
                  </td>
                </tr>
              ))}
            </SimpleTable>
          )}
          {q.upcoming.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-base font-semibold">Validées, à venir ({q.upcoming.length})</h3>
              <ul className="flex flex-col gap-2">
                {q.upcoming.map((l) => (
                  <li key={l.id} className="rounded-md border border-border bg-surface px-4 py-2">
                    <Link href={`/materiel/emprunts/${l.id}`} className="font-medium underline-offset-[3px] hover:underline">
                      {loanName(l)}
                    </Link>{" "}
                    <span className="text-fg-muted">
                      · {fullName(l.borrower)} · retrait {formatDateTime(l.plannedStart, TZ)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "retours" || tab === "retard" ? (
        <section aria-labelledby="t-retours">
          <h2 id="t-retours" className="sr-only">
            {tab === "retours" ? "Retours attendus" : "Emprunts en retard"}
          </h2>
          {returns.length === 0 ? (
            <NothingToDo text={tab === "retours" ? "Aucun retour n’est attendu." : "Aucun emprunt n’est en retard."} />
          ) : (
            <SimpleTable caption={tab === "retours" ? "Retours attendus" : "Emprunts en retard"} headers={["Matériel", "Emprunteur", "Créneau et projet", "Échéance", "Retour"]}>
              {returns.map((l) => {
                const today = l.plannedEnd < q.endOfToday;
                const days = Math.floor((q.now.getTime() - l.plannedEnd.getTime()) / 86_400_000);
                return (
                  <tr key={l.id}>
                    <LoanCells l={l} />
                    <td className={cellClass}>
                      {tab === "retard" ? (
                        <StatusBadge tone="danger">En retard{days >= 1 ? ` de ${days} jour${days > 1 ? "s" : ""}` : ""}</StatusBadge>
                      ) : today ? (
                        <StatusBadge tone="warning">À rendre aujourd’hui</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">À rendre plus tard</StatusBadge>
                      )}
                      <span className="mt-1 block text-sm text-fg-muted">{formatDateTime(l.plannedEnd, TZ)}</span>
                    </td>
                    <td className={cellClass}>
                      <ReturnButton loanId={l.id} name={loanName(l)} items={counterItems(l)} />
                    </td>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </section>
      ) : null}

      {tab === "pannes" ? (
        <section aria-labelledby="t-pannes">
          <h2 id="t-pannes" className="sr-only">
            Pannes en cours
          </h2>
          {q.incidents.length === 0 ? (
            <NothingToDo text="Aucune panne n’est ouverte." />
          ) : (
            <SimpleTable caption="Pannes et incidents ouverts" headers={["Exemplaire", "Problème", "Emprunts impactés", "Suite à donner"]}>
              {q.incidents.map((inc) => {
                const impacted = q.impacted.filter((x) => x.itemId === inc.itemId);
                const name = `${inc.item.label} (réf. ${inc.item.inventoryNumber})`;
                return (
                  <tr key={inc.id}>
                    <th scope="row" className={cn(cellClass, "font-medium")}>
                      {name}
                      <span className="block text-sm font-normal text-fg-muted">{inc.item.category.name}</span>
                    </th>
                    <td className={cellClass}>
                      <div className="flex flex-wrap gap-2">
                        <StatusBadge tone="danger">{INCIDENT_KIND_LABELS[inc.kind] ?? inc.kind}</StatusBadge>
                        <StatusBadge tone="warning">{INCIDENT_STATUS_LABELS[inc.status] ?? inc.status}</StatusBadge>
                      </div>
                      <p className="mt-1 max-w-md">{inc.description}</p>
                      <p className="text-sm text-fg-muted">
                        Signalé le {formatDateTime(inc.createdAt, TZ, true)}
                        {inc.reportedBy ? ` par ${fullName(inc.reportedBy)}` : ""}
                      </p>
                    </td>
                    <td className={cellClass}>
                      {impacted.length === 0 ? (
                        <span className="text-fg-muted">Aucun emprunt prévu</span>
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {impacted.map((x) => (
                            <li key={x.loan.id}>
                              <Link href={`/materiel/emprunts/${x.loan.id}`} className="underline underline-offset-[3px]">
                                {fullName(x.loan.borrower)}, retrait {formatDateTime(x.loan.plannedStart, TZ)}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className={cellClass}>
                      <IncidentStatusButtons incidentId={inc.id} name={name} status={inc.status} />
                    </td>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </section>
      ) : null}
    </PageFrame>
  );
}

export async function InventoryView() {
  const ctx = await getContext();
  if (!isManager(ctx)) {
    return (
      <PageFrame title="Inventaire">
        <Restricted message="L’inventaire est réservé au gestionnaire du matériel." />
      </PageFrame>
    );
  }
  const { cats, incidents, out } = await getInventory(ctx);
  const catOptions = cats.map((c) => ({ id: c.id, label: c.name }));
  return (
    <PageFrame
      title="Inventaire"
      description="Familles, exemplaires, états et pannes. Un exemplaire ayant un historique n’est jamais supprimé : il est archivé."
      actions={
        <div className="flex flex-wrap gap-2">
          <FamilyFormButton triggerLabel="Ajouter une famille" variant="secondary" families={cats.map((x) => ({ id: x.id, name: x.name }))} />
          {catOptions.length > 0 ? <ItemFormButton categories={catOptions} triggerLabel="Ajouter un exemplaire" variant="primary" /> : null}
        </div>
      }
    >
      {cats.length === 0 ? (
        <EmptyState icon={PackageOpen} title="L’inventaire est vide" description="Créez une famille de matériel puis ajoutez ses exemplaires." />
      ) : (
        cats.map((c) => (
          <section key={c.id} aria-labelledby={`cat-${c.id}`} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`cat-${c.id}`} className="text-lg font-semibold">
                {c.name} <span className="text-base font-normal text-fg-muted">({c.items.length})</span>
              </h2>
              <p className="text-sm text-fg-muted">
                {c.rule ? `${ruleSummary(c.rule)}. Retrait ${windowsSummary(c.rule.windows)}.` : "Aucune règle de prêt : famille non ouverte au prêt."}
              </p>
              <p className="text-sm text-fg-muted">
                Lieu de retrait : <PlaceText place={c.place} />.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <FamilyFormButton triggerLabel="Modifier la famille" ariaLabel={`Modifier la famille ${c.name}`} value={familyValue(c)} families={cats.map((x) => ({ id: x.id, name: x.name }))} />
                {c.items.length === 0 ? <DeleteFamilyButton id={c.id} name={c.name} /> : null}
              </div>
            </div>
            <SimpleTable caption={`Exemplaires de la famille ${c.name}`} headers={["Exemplaire", "État", "Statut", "Accessoires", "Actions"]}>
              {c.items.map((i) => {
                const name = `${i.label} (réf. ${i.inventoryNumber})`;
                const loan = out.get(i.id);
                return (
                  <tr key={i.id}>
                    <th scope="row" className={cn(cellClass, "font-medium")}>
                      {name}
                      {i.note ? <span className="block text-sm font-normal text-fg-muted">{i.note}</span> : null}
                    </th>
                    <td className={cellClass}>
                      <StatusBadge tone={conditionTone(i.condition)}>{CONDITION_LABELS[i.condition] ?? i.condition}</StatusBadge>
                    </td>
                    <td className={cellClass}>
                      <span>{ITEM_STATUS_LABELS[i.status] ?? i.status}</span>
                      {!i.operable && i.status === "DISPONIBLE" ? <span className="block text-sm text-danger-fg">Retiré du prêt (panne ouverte)</span> : null}
                      {loan ? (
                        <span className="block text-sm text-fg-muted">
                          Chez {fullName(loan.borrower)}, retour prévu {formatDateTime(loan.plannedEnd, TZ)}
                        </span>
                      ) : null}
                    </td>
                    <td className={cellClass}>{i.accessories.length > 0 ? i.accessories.join(", ") : "Aucun"}</td>
                    <td className={cellClass}>
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap gap-2">
                          <ItemFormButton
                            categories={catOptions}
                            triggerLabel="Modifier"
                            ariaLabel={`Modifier l’exemplaire : ${name}`}
                            value={{ id: i.id, categoryId: c.id, label: i.label, inventoryNumber: i.inventoryNumber, note: i.note ?? "", accessories: i.accessories.join(", "), condition: i.condition }}
                          />
                          <ReportIncidentButton itemId={i.id} itemName={name} label="Déclarer une panne" />
                        </div>
                        <ItemStatusButtons itemId={i.id} name={name} status={i.status} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </SimpleTable>
          </section>
        ))
      )}

      <section aria-labelledby="hist-pannes" className="flex flex-col gap-3">
        <h2 id="hist-pannes" className="text-lg font-semibold">
          Historique des pannes et incidents
        </h2>
        {incidents.length === 0 ? (
          <p className="text-fg-muted">Aucun incident enregistré.</p>
        ) : (
          <SimpleTable caption="Pannes et incidents" headers={["Exemplaire", "Problème", "État", "Date"]}>
            {incidents.map((i) => (
              <tr key={i.id}>
                <th scope="row" className={cn(cellClass, "font-medium")}>
                  {i.item.label} (réf. {i.item.inventoryNumber})
                </th>
                <td className={cellClass}>
                  {INCIDENT_KIND_LABELS[i.kind] ?? i.kind} : {i.description}
                </td>
                <td className={cellClass}>
                  <StatusBadge tone={i.status === "OUVERT" ? "danger" : i.status === "EN_REPARATION" ? "warning" : "success"}>{INCIDENT_STATUS_LABELS[i.status] ?? i.status}</StatusBadge>
                </td>
                <td className={cellClass}>{formatDateTime(i.createdAt, TZ, true)}</td>
              </tr>
            ))}
          </SimpleTable>
        )}
      </section>
    </PageFrame>
  );
}

export async function PlanningView() {
  const ctx = await getContext();
  if (!isManager(ctx)) {
    return (
      <PageFrame title="Planning d’occupation">
        <Restricted message="Le planning d’occupation est réservé au gestionnaire du matériel." />
      </PageFrame>
    );
  }
  const { cats, byItem } = await getPlanning(ctx);
  return (
    <PageFrame title="Planning d’occupation" description="Pour chaque objet : ses emprunts de la semaine passée aux 30 prochains jours.">
      {cats.length === 0 ? (
        <EmptyState icon={PackageOpen} title="Aucun matériel" description="Ajoutez des exemplaires dans l’inventaire pour suivre leur occupation." />
      ) : (
        cats.map((c) => (
          <section key={c.id} aria-labelledby={`pl-${c.id}`} className="flex flex-col gap-3">
            <h2 id={`pl-${c.id}`} className="text-lg font-semibold">
              {c.name}
            </h2>
            <ul className="flex flex-col gap-3">
              {c.items.map((i) => {
                const rows = [...(byItem.get(i.id) ?? [])].sort((a, b) => a.loan.plannedStart.getTime() - b.loan.plannedStart.getTime());
                return (
                  <li key={i.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                    <h3 className="flex flex-wrap items-center gap-2 font-medium">
                      <span>
                        {i.label} <span className="font-normal text-fg-muted">(réf. {i.inventoryNumber})</span>
                      </span>
                      {!i.operable ? <StatusBadge tone="danger">Indisponible (panne ou maintenance)</StatusBadge> : null}
                    </h3>
                    {rows.length === 0 ? (
                      <p className="text-sm text-fg-muted">Libre sur toute la période.</p>
                    ) : (
                      <ul className="flex flex-col gap-1.5">
                        {rows.map((r) => (
                          <li key={r.loan.id} className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                            <LoanStateBadge status={r.loan.status} />
                            <Link href={`/materiel/emprunts/${r.loan.id}`} className="underline underline-offset-[3px]">
                              <Period start={r.loan.plannedStart} end={r.loan.plannedEnd} />
                            </Link>
                            <span className="text-sm text-fg-muted">{fullName(r.loan.borrower)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </PageFrame>
  );
}

type InventoryCategory = Awaited<ReturnType<typeof getInventory>>["cats"][number];

const minutesToTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function familyValue(c: InventoryCategory): FamilyFormValue {
  const r = c.rule;
  const w = r?.windows ?? [];
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? "",
    pickupLocation: c.place?.location ?? "",
    photoUrl: c.photoUrl ?? "",
    companionCategoryIds: c.companionCategoryIds,
    lent: r !== null,
    maxDurationHours: String(r?.maxDurationHours ?? 72),
    minNoticeHours: String(r?.minNoticeHours ?? 24),
    maxItemsPerLoan: String(r?.maxItemsPerLoan ?? 5),
    maxItemsPerType: r?.maxItemsPerType == null ? "" : String(r.maxItemsPerType),
    bookingUnit: r?.bookingUnit ?? "LIBRE",
    requiresValidation: r?.requiresValidation ?? true,
    windows: w.length > 1 ? "complexe" : w.length === 1 ? { weekdays: w[0].weekdays, start: minutesToTime(w[0].start), end: minutesToTime(w[0].end) } : { weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" },
  };
}
