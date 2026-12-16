import type { ServerContext } from "@/server/context";
import {
  loadAbsencesToJustify,
  loadBookingsToValidate,
  loadConstraintsToReview,
  loadGradesToEnter,
  loadJustificationsToProcess,
  loadLoanQueue,
  loadMyLoans,
  loadSessions,
} from "@/server/dashboard";
import { loadAnnouncements } from "@/server/portail";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { StatusIcon } from "@/ui/StatusBadge";

export interface EssentialFlags {
  sessions: "student" | "teacher" | null;
  myLoans: boolean;
  loanQueue: boolean;
  absences: boolean;
  grades: boolean;
  constraints: boolean;
  justifications: boolean;
  bookings: boolean;
}

interface Item {
  key: string;
  /** Valeur mise en avant : une heure, un nombre. */
  value: string;
  label: string;
  href: string;
  urgent?: boolean;
}

const s = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** « L'essentiel » : ce qui compte maintenant, en une ligne, chaque point menant à l'écran concerné. */
export async function EssentialBlock({ ctx, flags }: { ctx: ServerContext; flags: EssentialFlags }) {
  const none = Promise.resolve(null);
  const [sessions, myLoans, queue, absences, grades, constraints, justifs, bookings, news] = await Promise.all([
    flags.sessions ? loadSessions(ctx, flags.sessions) : none,
    flags.myLoans ? loadMyLoans(ctx) : none,
    flags.loanQueue ? loadLoanQueue(ctx) : none,
    flags.absences ? loadAbsencesToJustify(ctx) : none,
    flags.grades ? loadGradesToEnter(ctx) : none,
    flags.constraints ? loadConstraintsToReview(ctx) : none,
    flags.justifications ? loadJustificationsToProcess(ctx) : none,
    flags.bookings ? loadBookingsToValidate(ctx) : none,
    loadAnnouncements(ctx, 10),
  ]);

  const items: Item[] = [];
  const next = sessions?.rows[0];
  if (next) {
    const start = next.range.split(" à ")[0] ?? next.range;
    items.push({
      key: "seance",
      value: start,
      label: `${next.isToday ? "Aujourd’hui" : next.day} : ${next.title}, ${next.room ?? "salle à préciser"}${next.note ? ` (${next.note.label.toLowerCase()})` : ""}`,
      href: "/emploi-du-temps",
      urgent: Boolean(next.note),
    });
  }
  if (myLoans && myLoans.total > 0) {
    const late = myLoans.rows.filter((l) => l.state.tone === "danger").length;
    items.push({
      key: "emprunts",
      value: String(late || myLoans.total),
      label: late ? s(late, "emprunt en retard à rendre", "emprunts en retard à rendre") : s(myLoans.total, "emprunt en cours", "emprunts en cours"),
      href: "/materiel",
      urgent: late > 0,
    });
  }
  if (queue && queue.toValidate + queue.late > 0) {
    if (queue.late) items.push({ key: "retards", value: String(queue.late), label: s(queue.late, "retour de matériel en retard", "retours de matériel en retard"), href: "/materiel", urgent: true });
    if (queue.toValidate) items.push({ key: "a-valider", value: String(queue.toValidate), label: s(queue.toValidate, "demande de matériel à valider", "demandes de matériel à valider"), href: "/materiel" });
  }
  if (absences && absences.total > 0) items.push({ key: "absences", value: String(absences.total), label: s(absences.total, "absence à justifier", "absences à justifier"), href: "/scolarite", urgent: true });
  if (grades && grades.total > 0) items.push({ key: "notes", value: String(grades.total), label: s(grades.total, "évaluation à noter", "évaluations à noter"), href: "/scolarite" });
  if (constraints && constraints.total > 0) items.push({ key: "contraintes", value: String(constraints.total), label: s(constraints.total, "contrainte à instruire", "contraintes à instruire"), href: "/previsionnel" });
  if (justifs && justifs.total > 0) items.push({ key: "justificatifs", value: String(justifs.total), label: s(justifs.total, "justificatif à traiter", "justificatifs à traiter"), href: "/scolarite" });
  if (bookings && bookings.total > 0) items.push({ key: "reservations", value: String(bookings.total), label: s(bookings.total, "réservation de salle à valider", "réservations de salle à valider"), href: "/salles" });
  const pinned = news.rows.filter((a) => a.pinned);
  if (pinned[0]) items.push({ key: "annonce", value: String(pinned.length), label: pinned.length > 1 ? "annonces importantes" : `annonce importante : ${pinned[0].title}`, href: pinned.length > 1 ? "/actualites" : `/actualites/${pinned[0].id}` });

  return (
    <section aria-labelledby="bloc-essentiel" className="rounded-[var(--radius-lg)] bg-[linear-gradient(110deg,#3f22c9_0%,#6a2fd1_45%,#b82f78_100%)] p-5 text-white shadow-raise md:p-7">
      <h2 id="bloc-essentiel" className="text-lg font-bold text-white!">
        L’essentiel du jour
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-white/85">Rien d’urgent aujourd’hui. Bonne journée.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-x-6 gap-y-1">
          {items.map((it) => (
            <li key={it.key}>
              <Link
                href={it.href}
                variant="quiet"
                className="-mx-2 flex min-h-11 items-baseline gap-3 rounded-[var(--radius-md)] px-2 py-2 text-white! no-underline data-[hovered]:bg-white/15"
              >
                <span className={cn("shrink-0 text-2xl font-extrabold tabular-nums", it.urgent ? "text-[#ffe08a]" : "text-white")}>{it.value}</span>
                <span className="min-w-0 font-semibold leading-snug">
                  {it.label}
                  {it.urgent ? (
                    <span className="ml-1.5 inline-flex translate-y-0.5 items-center">
                      <StatusIcon tone="warning" className="size-4 text-[#ffe08a]!" />
                      <span className="sr-only">, à traiter en priorité</span>
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
