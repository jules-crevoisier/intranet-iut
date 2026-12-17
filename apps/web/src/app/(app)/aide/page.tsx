import type { Metadata } from "next";
import { Suspense } from "react";
import { GUIDES, guidePour } from "@/features/aide/guides";
import { Card, PageHeader } from "@/ui";
import { Link } from "@/ui/Link";

export const metadata: Metadata = { title: "Aide et guide d’utilisation" };

export default function Page({ searchParams }: { searchParams: Promise<{ depuis?: string; guide?: string }> }) {
  return (
    <Suspense fallback={null}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenu({ searchParams }: { searchParams: Promise<{ depuis?: string; guide?: string }> }) {
  const { depuis, guide } = await searchParams;
  const choisi = GUIDES.find((g) => g.id === guide) ?? guidePour(typeof depuis === "string" && depuis.startsWith("/") ? depuis : "/");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Aide : ${choisi.titre}`}
        description={choisi.resume}
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Aide", href: "/aide" }]}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {choisi.taches.map((t) => (
            <Card key={t.titre} title={t.titre} headingLevel={2}>
              <ol className="list-decimal space-y-1 pl-5">
                {t.etapes.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
        <Card title="Tous les guides" headingLevel={2}>
          <ul className="flex flex-col gap-1">
            {GUIDES.map((g) => (
              <li key={g.id}>
                <Link href={`/aide?guide=${g.id}`} aria-current={g.id === choisi.id ? "page" : undefined} className={g.id === choisi.id ? "font-semibold" : undefined}>
                  {g.titre}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-fg-muted">Raccourci utile : Ctrl K ouvre la recherche dans toute l’application.</p>
        </Card>
      </div>
    </div>
  );
}
