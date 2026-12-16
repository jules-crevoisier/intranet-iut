import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { redirect } from "next/navigation";
import { getContext } from "@/server/context";
import { isManager } from "@/features/materiel/access";
import { CatalogueView } from "@/features/materiel/views-student";

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Entry({ searchParams }: { searchParams: SP }) {
  const ctx = await getContext();
  if (isManager(ctx)) redirect("/materiel/gestion");
  return <CatalogueView searchParams={searchParams} action="/materiel" />;
}

export const metadata: Metadata = { title: "Matériel" };

export default function Page({ searchParams }: { searchParams: SP }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement du catalogue" />}>
      <Entry searchParams={searchParams} />
    </Suspense>
  );
}
