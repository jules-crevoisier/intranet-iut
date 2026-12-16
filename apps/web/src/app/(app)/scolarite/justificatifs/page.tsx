import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { PageHeader } from "@/ui";
import { FileJustificatifs } from "@/features/scolarite/FileJustificatifs";
import * as droits from "@/features/scolarite/permissions";
import { fileJustificatifs } from "@/features/scolarite/queries";
import { AccesRefuse, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Justificatifs – Scolarité" };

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
  const fi = fil("Justificatifs", "/scolarite/justificatifs");
  if (!droits.estSecretariat(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Justificatifs" breadcrumbs={fi} />
        <AccesRefuse detail="Les justificatifs et leurs pièces ne sont visibles que du secrétariat désigné." />
      </PageShell>
    );
  const dossiers = await inTenant(ctx, (tx) => fileJustificatifs(tx, ctx));
  return (
    <PageShell>
      <PageHeader title="Traitement des justificatifs" description="Décidez : justifiée, refusée ou pièce complémentaire. Seule la décision est conservée à long terme." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/justificatifs" />
      <FileJustificatifs dossiers={dossiers} />
      <Glossaire />
    </PageShell>
  );
}
