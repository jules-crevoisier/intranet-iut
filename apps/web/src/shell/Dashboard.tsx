import { Suspense, type ReactNode } from "react";
import { getModule, type ModuleId } from "@/modules/registry";
import { getContext } from "@/server/context";
import { loadFirstName, today } from "@/server/dashboard";
import { getEnabledModuleIdsSafe } from "@/server/modules";
import { Skeleton, SkeletonGroup } from "@/ui/Skeleton";
import { BlockBoundary } from "./BlockBoundary";
import { EssentialBlock, type EssentialFlags } from "./EssentialBlock";
import { ProchainsRendus } from "@/features/agenda/ProchainsRendus";
import { AnnouncementsBlock, CampusAgendaBlock, QuickLinksBlock } from "./PortalBlocks";
import {
  AbsencesBlock,
  BlockSkeleton,
  BookingsBlock,
  ConstraintsBlock,
  GradesBlock,
  JustificationsBlock,
  LoanQueueBlock,
  ModulesBlock,
  MyLoansBlock,
  SessionsBlock,
  type SessionLinks,
} from "./DashboardBlocks";

interface Block {
  key: string;
  title: string;
  node: ReactNode;
}

function wrap(b: Block) {
  return (
    <BlockBoundary key={b.key} title={b.title}>
      <Suspense fallback={<BlockSkeleton title={b.title} />}>{b.node}</Suspense>
    </BlockBoundary>
  );
}

/** Accueil en portail : à gauche les actualités et la journée, à droite les accès et les tâches. */
function Layout3({ cols }: { cols: Block[][] }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 xl:grid-cols-3">
      {cols.filter((c) => c.length > 0).map((c, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-5">
          {c.map(wrap)}
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <SkeletonGroup label="Chargement de Ma journée" className="flex flex-col gap-8">
      <Skeleton className="h-9 w-72" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </SkeletonGroup>
  );
}

/** Tableau de bord « Ma journée » : blocs propres au rôle, lus en base, filtrés par les modules activés. */
export async function Dashboard() {
  const ctx = await getContext();
  const [enabled, firstName] = await Promise.all([getEnabledModuleIdsSafe(), loadFirstName(ctx)]);
  const day = today();

  /** Un bloc n'est proposé que si le module est ouvert à ce rôle et activé en base. */
  const has = (id: ModuleId) => getModule(id).roles.includes(ctx.role) && (!enabled || enabled.includes(id));
  const links: SessionLinks = {
    session: (id) => (has("cours") ? `/cours/seance/${id}` : "/emploi-du-temps"),
    call: has("scolarite") && ["enseignant", "responsable-formation", "chef-departement"].includes(ctx.role) ? (id) => `/scolarite/appel/${id}` : undefined,
  };

  const b = {
    seances: (mode: "student" | "teacher" | "scope", title: string): Block | null =>
      has("emploi-du-temps") ? { key: "seances", title, node: <SessionsBlock ctx={ctx} mode={mode} title={title} links={links} /> } : null,
    mesEmprunts: (): Block | null => (has("materiel") ? { key: "emprunts", title: "Mes emprunts en cours", node: <MyLoansBlock ctx={ctx} /> } : null),
    fileMateriel: (): Block | null => (has("materiel") ? { key: "file-materiel", title: "Demandes et retours de matériel", node: <LoanQueueBlock ctx={ctx} /> } : null),
    contraintes: (): Block | null => (has("previsionnel") ? { key: "contraintes", title: "Contraintes à instruire", node: <ConstraintsBlock ctx={ctx} /> } : null),
    justificatifs: (): Block | null => (has("scolarite") ? { key: "justificatifs", title: "Justificatifs à traiter", node: <JustificationsBlock ctx={ctx} /> } : null),
    notes: (title = "Notes à saisir"): Block | null => (has("scolarite") ? { key: "notes", title, node: <GradesBlock ctx={ctx} /> } : null),
    absences: (): Block | null => (has("scolarite") ? { key: "absences", title: "Absences à justifier", node: <AbsencesBlock ctx={ctx} /> } : null),
    reservations: (): Block | null => (has("salles") ? { key: "reservations", title: "Réservations de salle à valider", node: <BookingsBlock ctx={ctx} /> } : null),
  };

  const byRole: Record<typeof ctx.role, (Block | null)[]> = {
    etudiant: [b.seances("student", "Mes prochaines séances"), b.mesEmprunts(), b.absences()],
    enseignant: [b.seances("teacher", "Mes prochaines séances"), b.mesEmprunts(), b.notes()],
    "responsable-edt": [b.contraintes(), b.seances("scope", "Séances du jour concernées"), b.reservations()],
    "responsable-formation": [b.seances("scope", "Séances du jour du département"), b.notes("Notes à saisir ou à publier")],
    "chef-departement": [b.contraintes(), b.seances("scope", "Séances du jour du département")],
    gestionnaire: [b.fileMateriel(), b.reservations()],
    secretariat: [b.justificatifs(), b.notes("Notes à saisir ou à publier"), b.seances("scope", "Séances du jour du département")],
    direction: [b.seances("scope", "Séances du jour"), b.contraintes()],
    administrateur: [
      { key: "modules", title: "État des modules", node: <ModulesBlock enabled={enabled} /> },
      b.seances("scope", "Séances du jour"),
      b.contraintes(),
      b.reservations(),
      b.justificatifs(),
      b.fileMateriel(),
    ],
  };
  const blocks = byRole[ctx.role].filter((x): x is Block => x !== null);
  const sessions = blocks.filter((x) => x.key === "seances");
  const tasks = blocks.filter((x) => x.key !== "seances");
  const keys = new Set(blocks.map((x) => x.key));
  const flags: EssentialFlags = {
    sessions: ctx.role === "etudiant" && keys.has("seances") ? "student" : ctx.role === "enseignant" && keys.has("seances") ? "teacher" : null,
    myLoans: keys.has("emprunts"),
    loanQueue: keys.has("file-materiel"),
    absences: keys.has("absences"),
    grades: keys.has("notes"),
    constraints: keys.has("contraintes"),
    justifications: keys.has("justificatifs"),
    bookings: keys.has("reservations"),
  };
  // Trois colonnes : ma journée (séances, tâches), mes échéances, la vie de l'IUT. Tout l'essentiel tient sur un écran.
  const rendus: Block[] = has("agenda") ? [{ key: "rendus", title: "Prochains rendus", node: <ProchainsRendus ctx={ctx} /> }] : [];
  const col1: Block[] = [...sessions, ...tasks];
  const col2: Block[] = [...rendus, { key: "agenda", title: "Agenda de l’IUT", node: <CampusAgendaBlock ctx={ctx} /> }];
  const col3: Block[] = [{ key: "actualites", title: "À la une", node: <AnnouncementsBlock ctx={ctx} /> }, { key: "acces", title: "Accès rapides", node: <QuickLinksBlock ctx={ctx} /> }];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight md:text-[2rem]">
          {firstName ? (
            <>
              Bonjour <span className="text-accent">{firstName}</span>
            </>
          ) : (
            "Ma journée"
          )}
        </h1>
        <p className="text-lg font-semibold text-fg-muted first-letter:uppercase">{day.label}</p>
      </header>
      {wrap({ key: "essentiel", title: "L’essentiel du jour", node: <EssentialBlock ctx={ctx} flags={flags} /> })}
      <Layout3 cols={col1.length ? [col1, col2, col3] : [[...col2], col3]} />
    </div>
  );
}
