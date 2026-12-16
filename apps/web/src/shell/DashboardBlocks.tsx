import type { ReactNode } from "react";
import { modules, type ModuleId } from "@/modules/registry";
import {
  loadAbsencesToJustify,
  loadBookingsToValidate,
  loadConstraintsToReview,
  loadGradesToEnter,
  loadJustificationsToProcess,
  loadLoanQueue,
  loadMyLoans,
  loadSessions,
  type LoanLine,
  type PendingBlock,
  type SessionLine,
} from "@/server/dashboard";
import type { ServerContext } from "@/server/context";
import { Card } from "@/ui/Card";
import { IconChip } from "@/ui/IconChip";
import { themeForHref } from "@/ui/moduleTheme";
import { Link } from "@/ui/Link";
import { Skeleton, SkeletonGroup } from "@/ui/Skeleton";
import { StatusBadge } from "@/ui/StatusBadge";
import { SessionAgenda } from "./SessionAgenda";

/** Blocs du tableau de bord : composants serveur asynchrones, chacun avec sa propre lecture de données. */

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

export function BlockSkeleton({ title }: { title: string }) {
  return (
    <Card title={title}>
      <SkeletonGroup label={`Chargement : ${title}`} className="flex flex-col gap-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-1/2" />
      </SkeletonGroup>
    </Card>
  );
}

function BlockCard({ title, href, linkLabel, children }: { title: string; href: string; linkLabel: string; children: ReactNode }) {
  const mod = modules.find((m) => m.id === href.split("/")[1]);
  const theme = themeForHref(href);
  const icon = mod ? <IconChip icon={mod.icon} solid={theme.solid} /> : null;
  return (
    <Card
      title={title}
      icon={icon}
      surface={`${theme.tint}`}
      actions={
        <Link href={href} variant="quiet" aria-label={linkLabel} className="shrink-0 text-sm font-semibold text-accent!">
          Tout voir
        </Link>
      }
    >
      {children}
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-fg-muted">{children}</p>;
}

/** Une ligne : un titre qui est un lien, un état éventuel, un détail. Le badge passe sous le titre dans une colonne étroite. */
function Row({ href, title, lead, detail, badge, extra }: { href: string; title: string; lead?: string; detail?: string; badge?: ReactNode; extra?: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      {lead ? <p className="text-sm font-semibold tabular-nums text-accent-soft-fg">{lead}</p> : null}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <Link href={href} variant="quiet" className="min-w-0 break-words font-bold">
          {title}
        </Link>
        {badge}
      </div>
      {detail ? <p className="break-words text-fg-muted">{detail}</p> : null}
      {extra}
    </li>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col gap-4">{children}</ul>;
}

// ---------------------------------------------------------------- Séances

export interface SessionLinks {
  /** Lien de la séance : page du cours si le module est ouvert, sinon l'emploi du temps. */
  session: (id: string) => string;
  /** Lien vers l'appel de la séance (enseignant), si disponible. */
  call?: (id: string) => string;
}

function SessionRows({ rows, links }: { rows: SessionLine[]; links: SessionLinks }) {
  return (
    <List>
      {rows.map((s) => (
        <Row
          key={s.id}
          href={links.session(s.id)}
          title={s.title}
          lead={s.when}
          detail={s.meta}
          badge={s.note ? <StatusBadge tone={s.note.tone}>{s.note.label}</StatusBadge> : undefined}
          extra={
            links.call ? (
              <Link href={links.call(s.id)} variant="quiet" className="text-sm">
                Faire l’appel<span className="sr-only"> : {s.title}</span>
              </Link>
            ) : undefined
          }
        />
      ))}
    </List>
  );
}

export async function SessionsBlock({ ctx, mode, title, links }: { ctx: ServerContext; mode: "student" | "teacher" | "scope"; title: string; links: SessionLinks }) {
  const data = await loadSessions(ctx, mode);
  if (mode !== "scope" && data.rows.length > 0) {
    return (
      <section aria-labelledby="bloc-seances" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <h2 id="bloc-seances" className="flex items-center gap-3 text-xl font-bold">
          {(() => {
            const m = modules.find((x) => x.id === "emploi-du-temps");
            return m ? <IconChip icon={m.icon} solid={themeForHref("/emploi-du-temps").solid} /> : null;
          })()}
          {title}
        </h2>
        <SessionAgenda rows={data.rows} total={data.total} links={links} />
      </section>
    );
  }
  return (
    <BlockCard title={title} href="/emploi-du-temps" linkLabel="Ouvrir l’emploi du temps">
      {data.rows.length === 0 ? (
        <Empty>{mode === "scope" ? `Rien de prévu aujourd’hui.${data.next ? ` Prochaine séance : ${data.next}.` : ""}` : "Aucune séance à venir pour le moment."}</Empty>
      ) : (
        <>
          {data.total > data.rows.length ? (
            <p className="text-fg-muted">
              {data.rows.length} sur {data.total} séances.
            </p>
          ) : null}
          <SessionRows rows={data.rows} links={links} />
        </>
      )}
    </BlockCard>
  );
}

// ---------------------------------------------------------------- Matériel

function LoanRows({ rows }: { rows: LoanLine[] }) {
  return (
    <List>
      {rows.map((l) => (
        <Row
          key={l.id}
          href={`/materiel/emprunts/${l.id}`}
          title={l.title}
          detail={[l.who, l.due].filter(Boolean).join(" · ")}
          badge={<StatusBadge tone={l.state.tone}>{l.state.label}</StatusBadge>}
        />
      ))}
    </List>
  );
}

export async function MyLoansBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadMyLoans(ctx);
  return (
    <BlockCard title="Mes emprunts en cours" href="/materiel/emprunts" linkLabel="Ouvrir mes emprunts">
      {data.rows.length === 0 ? <Empty>Aucun emprunt en cours.</Empty> : <LoanRows rows={data.rows} />}
    </BlockCard>
  );
}

export async function LoanQueueBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadLoanQueue(ctx);
  return (
    <BlockCard title="Demandes et retours de matériel" href="/materiel/gestion" linkLabel="Ouvrir la gestion du matériel">
      {data.rows.length === 0 ? (
        <Empty>Aucune demande à valider, aucune remise ni aucun retour attendu aujourd’hui.</Empty>
      ) : (
        <>
          <p className="text-fg-muted">
            {data.toValidate} {plural(data.toValidate, "demande à valider", "demandes à valider")}, {data.late} {plural(data.late, "retard", "retards")}.
          </p>
          <LoanRows rows={data.rows} />
        </>
      )}
    </BlockCard>
  );
}

// ---------------------------------------------------------------- Contraintes

export async function ConstraintsBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadConstraintsToReview(ctx);
  return (
    <BlockCard title="Contraintes à instruire" href="/previsionnel/contraintes" linkLabel="Ouvrir les contraintes">
      {data.rows.length === 0 ? (
        <Empty>Aucune contrainte en attente d’instruction.</Empty>
      ) : (
        <>
          <p className="text-fg-muted">
            {data.total} {plural(data.total, "contrainte", "contraintes")} à instruire, la plus ancienne déposée le {data.oldest}.
          </p>
          <List>
            {data.rows.map((c) => (
              <Row key={c.id} href={`/previsionnel/contraintes/${c.id}`} title={`${c.teacher} : ${c.kind}`} detail={c.since} />
            ))}
          </List>
        </>
      )}
    </BlockCard>
  );
}

// ---------------------------------------------------------------- Scolarité et salles

function PendingRows({ data }: { data: PendingBlock }) {
  return (
    <>
      {data.total > data.rows.length ? (
        <p className="text-fg-muted">
          {data.rows.length} sur {data.total}.
        </p>
      ) : null}
      <List>
        {data.rows.map((r) => (
          <Row key={r.id} href={r.href} title={r.title} detail={r.detail} />
        ))}
      </List>
    </>
  );
}

export async function JustificationsBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadJustificationsToProcess(ctx);
  return (
    <BlockCard title="Justificatifs à traiter" href="/scolarite/justificatifs" linkLabel="Ouvrir les justificatifs">
      {data.rows.length === 0 ? <Empty>Aucun justificatif en attente.</Empty> : <PendingRows data={data} />}
    </BlockCard>
  );
}

export async function GradesBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadGradesToEnter(ctx);
  return (
    <BlockCard title={data.toPublish ? "Notes à saisir ou à publier" : "Notes à saisir"} href="/scolarite/notes" linkLabel="Ouvrir les notes">
      {data.rows.length === 0 ? <Empty>Aucune note en attente.</Empty> : <PendingRows data={data} />}
    </BlockCard>
  );
}

export async function AbsencesBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadAbsencesToJustify(ctx);
  return (
    <BlockCard title="Absences à justifier" href="/scolarite/absences" linkLabel="Ouvrir mes absences">
      {data.rows.length === 0 ? <Empty>Aucune absence à justifier.</Empty> : <PendingRows data={data} />}
    </BlockCard>
  );
}

export async function BookingsBlock({ ctx }: { ctx: ServerContext }) {
  const data = await loadBookingsToValidate(ctx);
  return (
    <BlockCard title="Réservations de salle à valider" href="/salles/reservations" linkLabel="Ouvrir les réservations de salle">
      {data.rows.length === 0 ? <Empty>Aucune réservation en attente de validation.</Empty> : <PendingRows data={data} />}
    </BlockCard>
  );
}

// ---------------------------------------------------------------- Administration

/** État des modules pour le nœud courant, d'après la base (héritage compris). */
export function ModulesBlock({ enabled }: { enabled: readonly ModuleId[] | null }) {
  const rows = modules.filter((m) => m.dbKeys.length > 0);
  return (
    <BlockCard title="État des modules" href="/administration/organisation" linkLabel="Gérer les modules">
      {enabled === null ? (
        <Empty>L’état des modules n’est pas disponible pour le moment.</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-medium">{m.label}</span>
              <StatusBadge tone={enabled.includes(m.id) ? "success" : "neutral"}>{enabled.includes(m.id) ? "Activé" : "Désactivé"}</StatusBadge>
            </li>
          ))}
        </ul>
      )}
    </BlockCard>
  );
}
