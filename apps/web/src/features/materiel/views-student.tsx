import Link from "next/link";
import { CalendarPlus, Search } from "lucide-react";
import { getContext } from "@/server/context";
import { Card, EmptyState, LinkButton, StatusBadge, Tab, TabList, TabPanel, Tabs } from "@/ui";
import { canDeclareNeed, canFollowNeeds, isManager, isStudent } from "./access";
import { CatalogueFilters } from "./CatalogueFilters";
import { ReserveForSessionButton } from "./ReserveForSession";
import { DAY_STATE_LABELS } from "./availability";
import { countMyOpenLoans, getCatalogue, getFamily, getLoan, getMyLoans, getStudentNeeds, getTeacherSessions, getWizardData, TZ } from "./data";
import { LoanWizard } from "./LoanWizard";
import { QrCode } from "./QrCode";
import { CancelLoanButton, ExtendLoanButton, HandOutButton, RefuseLoanButton, ReportIncidentButton, ReturnButton, ValidateLoanButton } from "./LoanActions";
import { needLink } from "./needs";
import { describeProject } from "./project";
import { ruleSummary, windowsSummary } from "./rules";
import { CONDITION_LABELS, conditionTone, loanCode, loanState } from "./states";
import { LoanStateBadge, PageFrame, Period, PlaceText, Restricted, fullName } from "./shared";
import { formatDateTime, formatDayFromKey } from "./tz";
import { notFound } from "next/navigation";
import { compter } from "@/lib/pluriel";

type SP = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/* ------------------------------ Catalogue ------------------------------ */

export async function CatalogueView({ searchParams, action }: { searchParams: SP; action: string }) {
  const ctx = await getContext();
  const sp = await searchParams;
  const q = first(sp.q).slice(0, 80);
  const categorie = first(sp.categorie);
  const jour = /^\d{4}-\d{2}-\d{2}$/.test(first(sp.jour)) ? first(sp.jour) : "";
  const { entries, categories, todayKey } = await getCatalogue(ctx, { q, categoryId: categorie && categorie !== "all" ? categorie : undefined, day: jour || undefined });
  const needs = isStudent(ctx) ? await getStudentNeeds(ctx) : [];
  const filtered = !!(q || (categorie && categorie !== "all") || jour);
  const student = isStudent(ctx);
  const teacher = canDeclareNeed(ctx);
  const seancesAVenir = teacher ? (await getTeacherSessions(ctx)).sessions.map((s) => ({ id: s.id, label: `${s.course.code} ${s.course.title}, ${formatDateTime(s.startsAt, TZ)}` })) : [];
  const mesReservations = teacher ? (await getMyLoans(ctx)).aVenir.filter((l) => l.sessionId) : [];

  return (
    <PageFrame
      title="Matériel"
      description={
        student
          ? "Choisissez du matériel, vérifiez sa disponibilité et réservez en trois étapes."
          : canDeclareNeed(ctx)
            ? "Réservez directement du matériel pour l’une de vos séances, ou déclarez un besoin de cours : dans ce cas ce sont vos étudiants qui l’empruntent."
            : "Catalogue du matériel prêtable."
      }
      actions={student ? <LinkButton href="/materiel/emprunter" variant="primary"><CalendarPlus aria-hidden /> Emprunter</LinkButton> : undefined}
    >
      {mesReservations.length > 0 ? (
        <section aria-labelledby="reservations-titre" className="flex flex-col gap-3">
          <h2 id="reservations-titre" className="text-lg font-semibold">
            Matériel que j’ai réservé pour mes séances
          </h2>
          <ul className="flex flex-col gap-2">
            {mesReservations.map((l) => (
              <li key={l.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    {l.session?.course.title ?? "Séance"} : {compter(l.items.length, "exemplaire")}
                  </p>
                  <p className="text-sm text-fg-muted">{l.items.map((i) => `${i.item.label} (réf. ${i.item.inventoryNumber})`).join(", ")}</p>
                  <p className="text-sm text-fg-muted">
                    <Period start={l.plannedStart} end={l.plannedEnd} />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <LinkButton href={`/materiel/emprunts/${l.id}`} variant="secondary">
                    Détail ou annulation
                    <span className="sr-only"> : {l.session?.course.title}</span>
                  </LinkButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {needs.length > 0 ? (
        <section aria-labelledby="besoins-titre" className="flex flex-col gap-3">
          <h2 id="besoins-titre" className="text-lg font-semibold">
            Matériel à emprunter pour vos cours
          </h2>
          <ul className="flex flex-col gap-2">
            {needs.map((n) => (
              <li key={n.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    {n.categoryName}, {n.quantity} par étudiant
                  </p>
                  <p className="text-sm text-fg-muted">
                    Pour « {n.sessionTitle} »{n.sessionStart ? `, séance le ${formatDateTime(n.sessionStart, TZ)}` : ""}. À emprunter avant le {formatDateTime(new Date(n.deadline), TZ)}.
                    {n.instruction ? ` Consigne : ${n.instruction}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={`/cours/seance/${n.sessionId}`} className="rounded-sm underline-offset-[3px] hover:underline">
                    Voir la séance
                  </Link>
                  {n.alreadyBorrowed ? (
                    <StatusBadge tone="success">Déjà emprunté</StatusBadge>
                  ) : (
                    <LinkButton href={needLink(n.id)} variant="primary">
                      Emprunter
                    </LinkButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <CatalogueFilters categories={categories} q={q} categoryId={categorie} day={jour} minDay={todayKey} action={action} />

      <section aria-labelledby="familles-titre" className="flex flex-col gap-3">
        <h2 id="familles-titre" className="text-lg font-semibold">
          Familles de matériel{jour ? ` disponibles le ${formatDayFromKey(jour, TZ)}` : ""}
          <span className="ml-2 text-base font-normal text-fg-muted">({entries.length})</span>
        </h2>
        {entries.length === 0 ? (
          <EmptyState
            icon={Search}
            headingLevel={3}
            title={filtered ? "Aucun matériel ne correspond à votre recherche" : "Aucun matériel disponible pour votre département."}
            description={filtered ? "Modifiez ou réinitialisez les filtres." : "Le catalogue se remplit au fur et à mesure que le gestionnaire ouvre des familles au prêt."}
            action={filtered ? <LinkButton href={action}>Réinitialiser les filtres</LinkButton> : undefined}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 md:flex-row md:items-start md:justify-between md:p-5">
                <div className="flex min-w-0 flex-col gap-2">
                  <h3 className="text-base font-semibold">
                    <Link href={`/materiel/familles/${e.id}`} className="rounded-sm underline-offset-[3px] hover:underline">
                      {e.name}
                    </Link>
                  </h3>
                  {e.description ? <p className="text-fg-muted">{e.description}</p> : null}
                  {e.sampleItems.length > 0 ? <p className="text-sm text-fg-muted">Par exemple : {e.sampleItems.join(", ")}.</p> : null}
                  {e.rule ? (
                    <p className="text-sm text-fg-muted">
                      {ruleSummary(e.rule)}. Retrait {windowsSummary(e.rule.windows)}.
                    </p>
                  ) : (
                    <p className="text-sm text-fg-muted">Prêt non ouvert : aucune règle de prêt n’est définie.</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-3 md:items-end">
                  {e.availableOnDay !== null ? (
                    <StatusBadge tone="success">
                      {e.availableOnDay} libre{e.availableOnDay > 1 ? "s" : ""} ce jour
                    </StatusBadge>
                  ) : e.availableNow > 0 ? (
                    <StatusBadge tone="success">
                      {e.availableNow} disponible{e.availableNow > 1 ? "s" : ""} aujourd’hui sur {e.total}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="danger">{e.unavailableText ?? "Indisponible"}</StatusBadge>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <LinkButton href={`/materiel/familles/${e.id}`} variant="secondary">
                      Voir la fiche
                    </LinkButton>
                    {student && e.rule ? (
                      <LinkButton href={`/materiel/emprunter?categorie=${e.id}`} variant="primary">
                        Emprunter
                      </LinkButton>
                    ) : null}
                    {teacher && e.rule ? <ReserveForSessionButton categoryId={e.id} familyName={e.name} sessions={seancesAVenir} /> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageFrame>
  );
}

/* ------------------------------ Fiche d'une famille ------------------------------ */

export async function FamilyView({ id }: { id: string }) {
  const ctx = await getContext();
  const data = await getFamily(ctx, id);
  if (!data) notFound();
  const { cat, days, incidents, place } = data;
  const student = isStudent(ctx);
  const blocked = new Set(incidents.map((i) => i.itemId));

  return (
    <PageFrame
      title={cat.name}
      description={cat.description ?? undefined}
      breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Matériel", href: "/materiel" }, { label: cat.name, href: `/materiel/familles/${cat.id}` }]}
      actions={student && cat.rule ? <LinkButton href={`/materiel/emprunter?categorie=${cat.id}`} variant="primary">Emprunter</LinkButton> : undefined}
    >
      <Card title="Règles de prêt" headingLevel={2}>
        {cat.rule ? (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[14rem_1fr]">
            <dt className="font-medium text-fg-muted">Durée, délai, quantité</dt>
            <dd>{ruleSummary(cat.rule)}</dd>
            <dt className="font-medium text-fg-muted">Retrait et retour</dt>
            <dd>
              {windowsSummary(cat.rule.windows)}. <PlaceText place={place} />.
            </dd>
            <dt className="font-medium text-fg-muted">Validation</dt>
            <dd>{cat.rule.requiresValidation ? "Chaque demande est validée par le gestionnaire." : "Confirmation automatique."}</dd>
          </dl>
        ) : (
          <p className="text-fg-muted">Cette famille n’est pas ouverte au prêt : aucune règle de prêt n’est définie.</p>
        )}
      </Card>

      <section aria-labelledby="dispo-titre" className="flex flex-col gap-3">
        <h2 id="dispo-titre" className="text-lg font-semibold">
          Disponibilité jour par jour
        </h2>
        <p className="text-sm text-fg-muted">Trois prochaines semaines. L’état tient compte des horaires de retrait, des fermetures, des pannes et des demandes en attente.</p>
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {days.map((d) => {
            const st = DAY_STATE_LABELS[d.state];
            return (
              <li key={d.dateKey} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium first-letter:uppercase">{formatDayFromKey(d.dateKey, TZ)}</span>
                <span className="flex flex-wrap items-center gap-3">
                  <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                  {d.state === "libre" || d.state === "partiel" ? (
                    <span className="text-sm text-fg-muted">
                      {d.free} sur {d.total} exemplaire{d.total > 1 ? "s" : ""}
                    </span>
                  ) : d.note ? (
                    <span className="text-sm text-fg-muted">{d.note}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="exemplaires-titre" className="flex flex-col gap-3">
        <h2 id="exemplaires-titre" className="text-lg font-semibold">
          Exemplaires ({cat.items.length})
        </h2>
        {cat.items.length === 0 ? (
          <p className="text-fg-muted">Aucun exemplaire n’est enregistré pour cette famille.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {cat.items.map((i) => (
              <li key={i.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 md:flex-row md:items-start md:justify-between">
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    {i.label} <span className="font-normal text-fg-muted">(réf. {i.inventoryNumber})</span>
                  </p>
                  {i.note ? <p className="text-sm text-fg-muted">{i.note}</p> : null}
                  <p className="text-sm text-fg-muted">Accessoires : {i.accessories.length > 0 ? i.accessories.join(", ") : "aucun"}.</p>
                </div>
                <div className="flex flex-col gap-2 md:items-end">
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge tone={conditionTone(i.condition)}>{CONDITION_LABELS[i.condition] ?? i.condition}</StatusBadge>
                    {!i.operable ? <StatusBadge tone="danger">{blocked.has(i.id) || i.condition === "HORS_SERVICE" ? "Indisponible (panne)" : "Indisponible (maintenance ou archivé)"}</StatusBadge> : null}
                  </div>
                  {canDeclareNeed(ctx) || isManager(ctx) ? <ReportIncidentButton itemId={i.id} itemName={`${i.label} (réf. ${i.inventoryNumber})`} label="Déclarer une panne" variant="ghost" /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageFrame>
  );
}

/* ------------------------------ Assistant ------------------------------ */

export async function BorrowView({ searchParams }: { searchParams: SP }) {
  const ctx = await getContext();
  const sp = await searchParams;
  if (!isStudent(ctx) && !isManager(ctx) && canFollowNeeds(ctx)) {
    return (
      <PageFrame title="Emprunter du matériel">
        <EmptyState
          title="Seuls les étudiants empruntent du matériel"
          description="Ce sont les étudiants qui empruntent. Déclarez un besoin de cours : le matériel apparaît sur la séance des étudiants avec un bouton « Emprunter »."
          action={<LinkButton href="/materiel/besoins" variant="primary">{canDeclareNeed(ctx) ? "Déclarer un besoin de cours" : "Voir les besoins de cours"}</LinkButton>}
        />
      </PageFrame>
    );
  }
  if (!isStudent(ctx)) {
    return (
      <PageFrame title="Emprunter du matériel">
        <Restricted message="L’assistant d’emprunt est réservé aux étudiants. Retrouvez les demandes dans la file du gestionnaire." />
      </PageFrame>
    );
  }
  const data = await getWizardData(ctx, { needId: first(sp.besoin) || undefined, categoryId: first(sp.categorie) || undefined });
  return (
    <PageFrame title="Emprunter du matériel" description="Trois étapes : le créneau et le matériel, le projet, la confirmation.">
      <LoanWizard data={data} />
    </PageFrame>
  );
}

/* ------------------------------ Mes emprunts ------------------------------ */

type MyLoan = Awaited<ReturnType<typeof getMyLoans>>["enCours"][number];

function LoanRow({ l }: { l: MyLoan }) {
  const names = l.items.map((i) => i.item.label);
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-semibold">
          <Link href={`/materiel/emprunts/${l.id}`} className="rounded-sm underline-offset-[3px] hover:underline">
            {names.join(", ")}
          </Link>
        </h3>
        <p className="text-sm text-fg-muted">
          <Period start={l.plannedStart} end={l.plannedEnd} />
        </p>
        <p className="text-sm text-fg-muted">{describeProject(l.projectKind, l.projectReason)}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <LoanStateBadge status={l.effective} withReserves={l.items.some((i) => i.returnCondition === "DEGRADE" || i.returnCondition === "HORS_SERVICE")} />
        <LinkButton href={`/materiel/emprunts/${l.id}`} variant="secondary" aria-label={`Ouvrir l’emprunt : ${names.join(", ")}`}>
          Ouvrir
        </LinkButton>
      </div>
    </li>
  );
}

export async function MyLoansView() {
  const ctx = await getContext();
  if (!isStudent(ctx)) {
    return (
      <PageFrame title="Mes emprunts">
        <Restricted message="Seuls les étudiants ont des emprunts personnels. Le gestionnaire retrouve tous les emprunts dans la file des demandes." />
      </PageFrame>
    );
  }
  const { enCours, aVenir, historique, open } = await getMyLoans(ctx);
  const total = await countMyOpenLoans(ctx);
  const empty = (text: string) => (
    <EmptyState
      headingLevel={3}
      title={text}
      action={<LinkButton href="/materiel">Parcourir le catalogue</LinkButton>}
    />
  );
  const list = (rows: MyLoan[], emptyText: string) => (rows.length === 0 ? empty(emptyText) : <ul className="flex flex-col gap-3">{rows.map((l) => <LoanRow key={l.id} l={l} />)}</ul>);
  return (
    <PageFrame
      title="Mes emprunts"
      description={`${open} emprunt${open > 1 ? "s" : ""} actif${open > 1 ? "s" : ""} (en cours et à venir). Compteur de l’accueil : ${total}.`}
      actions={<LinkButton href="/materiel/emprunter" variant="primary">Emprunter</LinkButton>}
    >
      <Tabs defaultSelectedKey={enCours.length > 0 || aVenir.length === 0 ? "cours" : "venir"}>
        <TabList aria-label="Mes emprunts">
          <Tab id="cours">En cours ({enCours.length})</Tab>
          <Tab id="venir">À venir ({aVenir.length})</Tab>
          <Tab id="histo">Historique ({historique.length})</Tab>
        </TabList>
        <TabPanel id="cours">{list(enCours, "Vous n’avez aucun emprunt en cours.")}</TabPanel>
        <TabPanel id="venir">{list(aVenir, "Vous n’avez aucun emprunt à venir.")}</TabPanel>
        <TabPanel id="histo">{list(historique, "Votre historique d’emprunts est vide.")}</TabPanel>
      </Tabs>
    </PageFrame>
  );
}

/* ------------------------------ Détail d'un emprunt ------------------------------ */

const HISTORY_LABELS: Record<string, string> = {
  "loan.create": "Demande déposée",
  "loan.validate": "Demande validée",
  "loan.refuse": "Demande refusée",
  "loan.cancel": "Emprunt annulé",
  "loan.handout": "Matériel remis",
  "loan.return": "Retour enregistré",
  "loan.overdue": "Passé en retard",
};

export async function LoanDetailView({ id }: { id: string }) {
  const ctx = await getContext();
  const data = await getLoan(ctx, id);
  if (!data) notFound();
  const { loan, history, place, effective, withReserves } = data;
  const manager = isManager(ctx);
  const own = loan.borrowerId === ctx.userId;
  const names = loan.items.map((i) => i.item.label).join(", ");
  const accessories = [...new Set(loan.items.flatMap((i) => i.item.accessories))];
  const state = loanState(effective, { withReserves });
  const counterItems = loan.items.map((i) => ({ id: i.itemId, name: `${i.item.label} (réf. ${i.item.inventoryNumber})`, accessories: i.item.accessories }));

  return (
    <PageFrame
      title={`Emprunt : ${names}`}
      description={`${state.label}. Code de retrait ${loanCode(loan.id)}.`}
      breadcrumbs={[
        { label: "Ma journée", href: "/" },
        { label: "Matériel", href: "/materiel" },
        { label: manager ? "File des demandes" : "Mes emprunts", href: manager ? "/materiel/gestion" : "/materiel/emprunts" },
        { label: names.length > 40 ? `${names.slice(0, 40)}…` : names, href: `/materiel/emprunts/${loan.id}` },
      ]}
      actions={
        effective !== "REFUSE" && effective !== "ANNULE" && (own || manager) ? (
          <LinkButton href={`/materiel/emprunts/${loan.id}/ics`} download variant="secondary">
            <CalendarPlus aria-hidden /> Ajouter à mon agenda
          </LinkButton>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <LoanStateBadge status={effective} withReserves={withReserves} />
        {effective === "EN_RETARD" ? <span className="font-medium text-danger-fg">Rapportez le matériel dès que possible.</span> : null}
      </div>

      {loan.status === "REFUSE" && loan.decisionNote ? (
        <div role="note" className="rounded-lg border border-border bg-danger-soft p-4 text-danger-fg">
          <p className="font-medium">Motif du refus</p>
          <p>{loan.decisionNote}</p>
        </div>
      ) : null}
      {loan.status === "ANNULE" ? (
        <div role="note" className="rounded-lg border border-border bg-surface-muted p-4">
          <p className="font-medium">Emprunt annulé{loan.cancelledAt ? ` le ${formatDateTime(loan.cancelledAt, TZ)}` : ""}</p>
          {loan.cancelReason ? <p>{loan.cancelReason}</p> : null}
        </div>
      ) : null}

      <Card title="Détail" headingLevel={2}>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[14rem_1fr]">
          {manager ? (
            <>
              <dt className="font-medium text-fg-muted">Emprunteur</dt>
              <dd>{fullName(loan.borrower)}</dd>
            </>
          ) : null}
          <dt className="font-medium text-fg-muted">Fenêtre de retrait et de retour</dt>
          <dd>
            <Period start={loan.plannedStart} end={loan.plannedEnd} />
          </dd>
          <dt className="font-medium text-fg-muted">Lieu de retrait</dt>
          <dd>
            <PlaceText place={place} />
          </dd>
          <dt className="font-medium text-fg-muted">Code de retrait</dt>
          <dd>
            <span className="font-mono text-lg tracking-wider">{loanCode(loan.id)}</span> <span className="text-sm text-fg-muted">à donner au comptoir</span>
            {own && (loan.status === "VALIDE" || effective === "SORTI") ? (
              <div className="mt-3">
                <QrCode chemin={`/materiel/gestion?code=${loanCode(loan.id)}`} titre={`QR code de l’emprunt ${loanCode(loan.id)}`} />
                <p className="mt-1 text-sm text-fg-muted">Ou présentez ce QR code au comptoir.</p>
              </div>
            ) : null}
          </dd>
          <dt className="font-medium text-fg-muted">Projet</dt>
          <dd>{describeProject(loan.projectKind, loan.projectReason)}</dd>
          {loan.session ? (
            <>
              <dt className="font-medium text-fg-muted">Séance liée</dt>
              <dd>
                <Link href={`/cours/seance/${loan.session.id}`}>{loan.session.course.title}</Link>, le {formatDateTime(loan.session.startsAt, TZ)}
              </dd>
            </>
          ) : null}
          <dt className="font-medium text-fg-muted">Accessoires attendus</dt>
          <dd>{accessories.length > 0 ? accessories.join(", ") : "Aucun accessoire déclaré."}</dd>
          {loan.validatedBy && loan.status !== "DEMANDE" ? (
            <>
              <dt className="font-medium text-fg-muted">Traité par</dt>
              <dd>{fullName(loan.validatedBy)}</dd>
            </>
          ) : null}
        </dl>
      </Card>

      <section aria-labelledby="mat-titre" className="flex flex-col gap-3">
        <h2 id="mat-titre" className="text-lg font-semibold">
          Matériel et exemplaires attribués
        </h2>
        <ul className="flex flex-col gap-3">
          {loan.items.map((i) => (
            <li key={i.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">
                  {i.item.label} <span className="font-normal text-fg-muted">(réf. {i.item.inventoryNumber})</span>
                </p>
                <p className="text-sm text-fg-muted">
                  {i.item.category.name}
                  {i.returnCondition ? ` · État au retour : ${CONDITION_LABELS[i.returnCondition] ?? i.returnCondition}` : ""}
                </p>
              </div>
              {(own || manager) && (effective === "SORTI" || effective === "EN_RETARD" || effective === "RENDU") ? (
                <ReportIncidentButton itemId={i.itemId} itemName={`${i.item.label} (réf. ${i.item.inventoryNumber})`} loanId={loan.id} />
              ) : null}
            </li>
          ))}
        </ul>
        {loan.incidents.length > 0 ? (
          <p className="text-sm text-fg-muted">{compter(loan.incidents.length, "fiche de panne liée", "fiches de panne liées")} à cet emprunt.</p>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2">
        {manager && loan.status === "DEMANDE" ? (
          <>
            <ValidateLoanButton loanId={loan.id} name={names} />
            <RefuseLoanButton loanId={loan.id} name={names} />
          </>
        ) : null}
        {manager && loan.status === "VALIDE" ? <HandOutButton loanId={loan.id} name={names} items={counterItems} /> : null}
        {manager && (effective === "SORTI" || effective === "EN_RETARD") ? <ReturnButton loanId={loan.id} name={names} items={counterItems} /> : null}
        {own && (loan.status === "VALIDE" || effective === "SORTI") ? <ExtendLoanButton loanId={loan.id} currentEnd={formatDateTime(loan.plannedEnd, TZ)} /> : null}
        {(own || manager) && (loan.status === "DEMANDE" || loan.status === "VALIDE") ? <CancelLoanButton loanId={loan.id} /> : null}
        {manager && loan.status === "VALIDE" ? <RefuseLoanButton loanId={loan.id} name={names} /> : null}
      </div>

      <section aria-labelledby="histo-titre" className="flex flex-col gap-3">
        <h2 id="histo-titre" className="text-lg font-semibold">
          Historique
        </h2>
        {history.length === 0 ? (
          <p className="text-fg-muted">Aucun changement enregistré.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {history.map((h) => (
              <li key={h.id} className="rounded-md border border-border bg-surface px-4 py-2">
                <span className="font-medium">{HISTORY_LABELS[h.action] ?? h.action}</span>
                <span className="text-fg-muted">
                  {" "}
                  le {formatDateTime(h.createdAt, TZ, true)}
                  {h.actor ? `, par ${fullName(h.actor)}` : ", automatiquement"}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </PageFrame>
  );
}
