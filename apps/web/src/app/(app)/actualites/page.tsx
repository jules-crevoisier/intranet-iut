import type { Metadata } from "next";
import { Suspense } from "react";
import { Newspaper } from "lucide-react";
import { Chargement } from "@/features/administration/commun/Chargement";
import { ListeActualites } from "@/features/portail/ListeActualites";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { PageHeader } from "@/ui";

export const metadata: Metadata = { title: "Actualités" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("actualites");
  const m = getModule("actualites");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={m.label} description={m.description} breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: m.label, href: m.route }]} />
      <Suspense fallback={<Chargement label="Chargement des actualités" />}>
        <ListeActualites searchParams={searchParams} icone={Newspaper} />
      </Suspense>
    </div>
  );
}
