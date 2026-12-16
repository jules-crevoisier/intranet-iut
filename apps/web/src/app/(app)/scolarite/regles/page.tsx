import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { PageHeader } from "@/ui";
import { lireRegles } from "@/features/scolarite/data";
import * as droits from "@/features/scolarite/permissions";
import { ReglesForm } from "@/features/scolarite/ReglesForm";
import { AccesRefuse, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Règles et paramètres – Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu />
    </Suspense>
  );
}

async function Contenu() {
  const ctx = await getContext();
  const fi = fil("Règles et paramètres", "/scolarite/regles");
  if (!droits.estGestion(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Règles et paramètres" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const regles = await inTenant(ctx, (tx) => lireRegles(tx, ctx.organizationId));
  return (
    <PageShell>
      <PageHeader title="Règles de calcul et paramètres" description="Seuils, compensation, bonification, codes de décision de jury, délais et durées de conservation." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/regles" />
      <ReglesForm key={regles.version} regles={regles} peutModifier={droits.peutParametrer(ctx.dbRole)} />
      <Glossaire />
    </PageShell>
  );
}
