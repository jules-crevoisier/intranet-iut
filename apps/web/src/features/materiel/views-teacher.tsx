import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/server/context";
import { Card, EmptyState, LinkButton, StatusBadge } from "@/ui";
import { canDeclareNeed, canFollowNeeds } from "./access";
import { getSessionForNeed, getTeacherSessions, TZ } from "./data";
import { NeedForm, NeedRowActions } from "./NeedForm";
import { ReserveKitButton } from "./ReserveKit";
import { effectiveStatus } from "./rules";
import { PageFrame, Restricted, SimpleTable, cellClass, fullName } from "./shared";
import { loanState } from "./states";
import { formatDateTime } from "./tz";

export async function NeedsListView() {
  const ctx = await getContext();
  if (!canFollowNeeds(ctx)) {
    return (
      <PageFrame title="Besoins de cours">
        <Restricted message="Les besoins de cours sont déclarés par les enseignants. Les étudiants les retrouvent sur leur séance." />
      </PageFrame>
    );
  }
  const { sessions, needs, orphans, familles, reserveParSeance } = await getTeacherSessions(ctx);
  return (
    <PageFrame
      title={canDeclareNeed(ctx) ? "Matériel pour mes séances" : "Besoins de cours"}
      description={
        canDeclareNeed(ctx)
          ? "Réservez en une fois le matériel de votre séance. Si chaque étudiant doit emprunter lui-même, demandez-le-leur."
          : "Consultez le matériel demandé pour les séances à venir et le suivi des emprunts. Les besoins sont déclarés par les enseignants et les responsables de formation."
      }
    >
      {orphans.length > 0 ? (
        <section aria-labelledby="orphelins" className="flex flex-col gap-3 rounded-lg border border-border bg-warning-soft p-4 text-warning-fg">
          <h2 id="orphelins" className="text-lg font-semibold">
            Besoins sans séance
          </h2>
          <p>La séance de ces besoins a été annulée ou supprimée : retirez-les ou reportez-les sur une autre séance.</p>
          <ul className="flex flex-col gap-3">
            {orphans.map((n) => (
              <li key={n.id} className="flex flex-col gap-2">
                <span className="font-medium">
                  {n.categoryName} pour « {n.sessionTitle} »
                </span>
                {canDeclareNeed(ctx) ? <NeedRowActions needId={n.id} label={`${n.categoryName} pour ${n.sessionTitle}`} withRemind={false} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="seances" className="flex flex-col gap-3">
        <h2 id="seances" className="text-lg font-semibold">
          Vos prochaines séances
        </h2>
        {sessions.length === 0 ? (
          <EmptyState headingLevel={3} title="Aucune séance à venir" description="Les séances publiées dans l’emploi du temps apparaîtront ici. Un besoin ne peut porter que sur une séance future." />
        ) : (
          <ul className="flex flex-col gap-3">
            {sessions.map((s) => {
              const mine = needs.filter((n) => n.sessionId === s.id && !n.sessionCancelled);
              const reserve = reserveParSeance.get(s.id) ?? [];
              const label = `${s.course.title}, ${formatDateTime(s.startsAt, TZ)}`;
              return (
                <li key={s.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold">
                      <Link href={`/materiel/besoins/${s.id}`} className="rounded-sm underline-offset-[3px] hover:underline">
                        {s.course.code} {s.course.title}
                      </Link>
                    </h3>
                    <p className="text-sm text-fg-muted">
                      {formatDateTime(s.startsAt, TZ)}
                      {s.room ? `, ${s.room.name}` : ""} · {s.groups.map((g) => g.group.name).join(", ") || "Groupes non précisés"}
                    </p>
                    {reserve.length > 0 ? (
                      <p className="flex flex-wrap items-center gap-2 text-sm">
                        <StatusBadge tone="success">Réservé</StatusBadge>
                        {reserve.map((r) => (
                          <Link key={r.loanId} href={`/materiel/emprunts/${r.loanId}`} className="rounded-sm underline underline-offset-[3px]">
                            {r.resume}
                          </Link>
                        ))}
                      </p>
                    ) : null}
                    {mine.length > 0 ? <p className="text-sm">Demandé aux étudiants : {mine.map((n) => `${n.categoryName} (${n.quantity} par étudiant)`).join(", ")}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canDeclareNeed(ctx) ? <ReserveKitButton sessionId={s.id} sessionLabel={label} familles={familles} dejaReserve={reserve.length > 0} /> : null}
                    <LinkButton href={`/materiel/besoins/${s.id}`} variant="secondary" aria-label={`${!canDeclareNeed(ctx) ? "Consulter le suivi" : mine.length > 0 ? "Voir la demande aux étudiants" : "Demander aux étudiants"} : ${label}`}>
                      {!canDeclareNeed(ctx) ? "Consulter le suivi" : mine.length > 0 ? "Voir la demande aux étudiants" : "Demander aux étudiants"}
                    </LinkButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PageFrame>
  );
}

export async function NeedSessionView({ sessionId }: { sessionId: string }) {
  const ctx = await getContext();
  if (!canFollowNeeds(ctx)) {
    return (
      <PageFrame title="Besoin de cours">
        <Restricted message="Seuls les enseignants, les responsables de formation et les chefs de département consultent les besoins de cours." />
      </PageFrame>
    );
  }
  const data = await getSessionForNeed(ctx, sessionId);
  if (!data) notFound();
  const { session, students, needs, catalog, loans, now, isFuture } = data;
  const title = `${session.course.code} ${session.course.title}`;
  const categories = catalog
    .filter((c) => c.rule)
    .map((c) => ({ id: c.id, name: c.name, minNoticeHours: c.rule!.minNoticeHours, maxItemsPerLoan: c.rule!.maxItemsPerLoan, operable: c.items.filter((i) => i.operable).length }));
  const borrowed = students.filter((s) => loans.some((l) => l.borrowerId === s.id && l.status !== "REFUSE" && l.status !== "ANNULE")).length;

  return (
    <PageFrame
      title={`Besoin de matériel : ${title}`}
      description={`Séance du ${formatDateTime(session.startsAt, TZ)}${session.room ? `, ${session.room.name}` : ""}. ${students.length} étudiant${students.length > 1 ? "s" : ""} concerné${students.length > 1 ? "s" : ""}.`}
      actions={
        <LinkButton href={`/cours/seance/${session.id}`} variant="secondary">
          Voir la séance
        </LinkButton>
      }
      breadcrumbs={[
        { label: "Ma journée", href: "/" },
        { label: "Matériel", href: "/materiel" },
        { label: "Matériel pour mes séances", href: "/materiel/besoins" },
        { label: title, href: `/materiel/besoins/${session.id}` },
      ]}
    >
      {session.status === "ANNULEE" ? (
        <p role="alert" className="rounded-lg border border-border bg-warning-soft p-4 font-medium text-warning-fg">
          Cette séance est annulée : le besoin est orphelin. Les emprunts liés sont signalés au gestionnaire.
        </p>
      ) : null}

      {needs.length > 0 ? (
        <section aria-labelledby="declares" className="flex flex-col gap-3">
          <h2 id="declares" className="text-lg font-semibold">
            Besoins déclarés
          </h2>
          <ul className="flex flex-col gap-3">
            {needs.map((n) => (
              <li key={n.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-medium">
                    {n.categoryName}, {n.quantity} par étudiant
                  </p>
                  <p className="text-sm text-fg-muted">
                    À emprunter avant le {formatDateTime(new Date(n.deadline), TZ)}.{n.instruction ? ` Consigne : ${n.instruction}` : ""}
                  </p>
                </div>
                {canDeclareNeed(ctx) ? <NeedRowActions needId={n.id} label={`${n.categoryName} pour ${title}`} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canDeclareNeed(ctx) && isFuture && session.status !== "ANNULEE" ? (
        <Card title={needs.length > 0 ? "Modifier ou ajouter un besoin" : "Déclarer un besoin"} headingLevel={2}>
          <NeedForm
            key={needs.map((n) => n.categoryId).join(",")}
            sessionId={session.id}
            sessionStartIso={session.startsAt.toISOString()}
            nowIso={now.toISOString()}
            students={students.length}
            categories={categories}
            existing={needs.map((n) => ({ categoryId: n.categoryId, quantity: n.quantity, deadline: n.deadline, instruction: n.instruction }))}
          />
        </Card>
      ) : null}

      {needs.length > 0 ? (
        <section aria-labelledby="suivi" className="flex flex-col gap-3">
          <h2 id="suivi" className="text-lg font-semibold">
            Suivi des emprunts de la promotion
          </h2>
          {students.length === 0 ? (
            <p className="text-fg-muted">Aucun étudiant n’est rattaché aux groupes de cette séance.</p>
          ) : (
            <>
              <p aria-live="polite" className="text-fg-muted">
                {borrowed} étudiant{borrowed > 1 ? "s ont" : " a"} emprunté sur {students.length}.
              </p>
              <SimpleTable caption="État d’emprunt des étudiants de la séance" headers={["Étudiant", "État d’emprunt"]}>
                {students.map((s) => {
                  const mine = loans.filter((l) => l.borrowerId === s.id);
                  const loan = mine.find((l) => l.status !== "REFUSE" && l.status !== "ANNULE");
                  const st = loan ? loanState(effectiveStatus(loan.status, loan.plannedEnd, now)) : null;
                  return (
                    <tr key={s.id}>
                      <th scope="row" className={`${cellClass} font-medium`}>
                        {fullName(s)}
                      </th>
                      <td className={cellClass}>{st ? <StatusBadge tone={st.tone}>{st.label}</StatusBadge> : <StatusBadge tone="neutral">Pas encore emprunté</StatusBadge>}</td>
                    </tr>
                  );
                })}
              </SimpleTable>
            </>
          )}
        </section>
      ) : null}
    </PageFrame>
  );
}
