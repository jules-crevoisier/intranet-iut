import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, type ServerContext } from "@/server/context";
import { PageHeader } from "@/ui";
import { AdminNav } from "./AdminNav";
import { AccesRefuse } from "./commun/AccesRefuse";
import { Chargement } from "./commun/Chargement";
import { peutAcceder, type SectionAdmin } from "./droits";

export type Recherche = Record<string, string | string[] | undefined>;

interface Props {
  section: SectionAdmin;
  titre: string;
  description: string;
  /** Fil d'Ariane : intitulé de la section (absent pour le tableau de bord). */
  contenu: (ctx: ServerContext, recherche: Recherche) => Promise<ReactNode>;
  searchParams?: Promise<Recherche>;
}

/** Squelette d'une page d'administration : garde de module, titre unique, chargement, contrôle de rôle. */
export function PageAdmin({ section, titre, description, contenu, searchParams }: Props) {
  assertModuleEnabled("administration");
  const crumbs = [
    { label: "Ma journée", href: "/" },
    { label: "Administration", href: "/administration" },
    ...(section === "tableau" ? [] : [{ label: titre, href: `/administration/${section}` }]),
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={titre} description={description} breadcrumbs={crumbs} />
      <Suspense fallback={<div className="h-11" />}>
        <AdminNav />
      </Suspense>
      <Suspense fallback={<Chargement label={`Chargement : ${titre}`} />}>
        <Corps section={section} contenu={contenu} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Corps({ section, contenu, searchParams }: Pick<Props, "section" | "contenu" | "searchParams">) {
  const [ctx, recherche] = await Promise.all([getContext(), searchParams ?? Promise.resolve({})]);
  // Direction et secrétariat n'ont que les sections du portail : on les y conduit au lieu d'un refus.
  if (section === "tableau" && !peutAcceder(ctx.role, section) && peutAcceder(ctx.role, "annonces")) redirect("/administration/annonces");
  if (!peutAcceder(ctx.role, section))
    return <AccesRefuse detail="Cette section est réservée aux administrateurs (et, pour les annonces et les liens rapides, à la direction et au secrétariat ; et, pour le référentiel de leur département, aux responsables de l’emploi du temps et aux chefs de département)." />;
  return <>{await contenu(ctx, recherche)}</>;
}

export const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
