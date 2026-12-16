import { BandeauAppel } from "@/features/scolarite/BandeauAppel";
import { Suspense, type ReactNode } from "react";
import { getModule, type ModuleId } from "@/modules/registry";
import { getContext } from "@/server/context";
import { loadFirstName } from "@/server/dashboard";
import { getEnabledModuleIdsSafe } from "@/server/modules";
import { Skeleton, SkeletonGroup } from "@/ui/Skeleton";
import { BlockBoundary } from "./BlockBoundary";
import { ProfileCard } from "./ProfileCard";
import { HomeGrid } from "./HomeGrid";
import { resolveLayout, type Zone } from "./home-layout";
import { loadSavedHomeLayout } from "@/server/home-layout";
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
  const rendus: Block[] = has("agenda") ? [{ key: "rendus", title: "Prochains rendus", node: <ProchainsRendus ctx={ctx} /> }] : [];
  // Colonnes d'origine : ma journée (séances, tâches, rendus), la vie de l'IUT (à la une, agenda), accès rapides à gauche.
  const origine: { zone: Zone; block: Block }[] = [
    { zone: "gauche", block: { key: "acces", title: "Accès rapides", node: <QuickLinksBlock ctx={ctx} /> } },
    ...[...sessions, ...tasks, ...rendus].map((block) => ({ zone: "centre" as Zone, block })),
    { zone: "droite", block: { key: "actualites", title: "À la une", node: <AnnouncementsBlock ctx={ctx} /> } },
    { zone: "droite", block: { key: "agenda", title: "Agenda de l’IUT", node: <CampusAgendaBlock ctx={ctx} /> } },
  ];
  const layout = resolveLayout(origine.map((o) => ({ key: o.block.key, title: o.block.title, zone: o.zone })), await loadSavedHomeLayout(ctx));
  const nodes: Record<string, ReactNode> = {};
  for (const o of origine) if (!layout.hidden.includes(o.block.key)) nodes[o.block.key] = wrap(o.block);

  return (
    <HomeGrid
      layout={layout}
      titles={Object.fromEntries(origine.map((o) => [o.block.key, o.block.title]))}
      nodes={nodes}
      profile={<ProfileCard />}
      heading={<h1 className="px-1 pt-4 text-2xl font-normal leading-tight md:text-[1.625rem]">{firstName ? `Bonjour ${firstName} !` : "Ma journée"}</h1>}
      appel={<BandeauAppel />}
    />
  );
}
