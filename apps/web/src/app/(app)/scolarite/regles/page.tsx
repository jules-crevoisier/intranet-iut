import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { PageHeader } from "@/ui";
import { lireRegles, lireRevisionsRegles } from "@/features/scolarite/data";
import * as droits from "@/features/scolarite/permissions";
import { ReglesForm } from "@/features/scolarite/ReglesForm";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, Glossaire, PageShell, SousNav } from "@/features/scolarite/ui-parts";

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
  if (!droits.estGestion(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Règles et paramètres" />
        <AccesRefuse />
      </PageShell>
    );
  const { regles, revisions } = await inTenant(ctx, async (tx) => ({ regles: await lireRegles(tx, ctx.organizationId), revisions: await lireRevisionsRegles(tx, ctx.organizationId) }));
  return (
    <PageShell>
      <PageHeader title="Règles de calcul et paramètres" description="Seuils, compensation, bonification, codes de décision de jury, délais et durées de conservation." />
      <SousNav role={ctx.dbRole} courant="/scolarite/regles" />
      <ReglesForm key={regles.version} regles={regles} peutModifier={droits.peutParametrer(ctx.dbRole)} />
      <section aria-labelledby="historique" className="flex flex-col gap-3">
        <h2 id="historique" className="text-lg font-semibold">
          Historique des versions
        </h2>
        <p className="text-fg-muted">Chaque version reste consultable : les calculs de semestre et les décisions de jury indiquent la version des règles utilisée dans le journal d’audit.</p>
        <Tableau
          label="Versions des règles de scolarité"
          columns={[
            { id: "v", header: "Version", isRowHeader: true, align: "end", cell: (r) => (r.version === regles.version ? `${r.version} (en vigueur)` : r.version) },
            { id: "q", header: "Enregistrée le", cell: (r) => r.quand },
            { id: "a", header: "Auteur", cell: (r) => r.auteur },
            { id: "n", header: "Motif", cell: (r) => r.note || "—" },
          ]}
          rows={revisions}
          emptyState={<p className="p-6 text-center text-fg-subtle">Aucune version enregistrée : les valeurs par défaut s’appliquent jusqu’à la première modification.</p>}
        />
      </section>
      <Glossaire />
    </PageShell>
  );
}
