import { getContext } from "@/server/context";
import { versionLabels } from "./access";
import { Card, Link, PageHeader, StatusBadge } from "@/ui";
import { Denied, Missing } from "./Denied";
import { DuplicateForm } from "./DuplicateForm";
import { getSpace } from "./queries";

export async function VersionsPage({ params }: { params: Promise<{ spaceId: string }> }) {
  const { spaceId } = await params;
  const ctx = await getContext();
  const res = await getSpace(ctx, spaceId);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing what="Cet espace de cours" />;
  const d = res.data;
  const isTeam = d.relation === "equipe";
  const all = [
    { spaceId: d.space.id, yearLabel: d.course.yearLabel, status: d.status, here: true },
    ...d.archives.map((a) => ({ ...a, here: false })),
  ].sort((a, b) => b.yearLabel.localeCompare(a.yearLabel));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Versions de ${d.course.code} ${d.course.title}`}
        description="Un cours existe une fois par année universitaire. Une seule version est active et visible des étudiants."
        breadcrumbs={[
          { label: "Cours", href: "/cours" },
          { label: d.course.code, href: `/cours/${d.space.id}` },
          { label: "Versions", href: `/cours/${d.space.id}/versions` },
        ]}
      />
      <Card title="Années disponibles">
        <ul className="flex flex-col divide-y divide-border">
          {all.map((v) => (
            <li key={v.spaceId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                <Link href={`/cours/${v.spaceId}`} variant="quiet" className="font-medium">
                  Année {v.yearLabel}
                </Link>
                {v.here ? " (page courante)" : ""}
              </span>
              <StatusBadge tone={v.status === "ACTIVE" ? "success" : v.status === "ARCHIVEE" ? "neutral" : "info"}>{versionLabels[v.status]}</StatusBadge>
            </li>
          ))}
        </ul>
        <p className="text-sm text-fg-muted">
          L’année active est celle que l’établissement a déclarée courante : les années passées passent en archives et restent lisibles par leurs auteurs et par les étudiants de l’époque.
        </p>
      </Card>
      {isTeam ? (
        <Card title="Dupliquer vers une année plus récente">
          {d.status === "A_VENIR" ? (
            <p className="text-fg-muted">Cette version est déjà celle d’une année à venir. Ouvrez la version précédente pour la dupliquer.</p>
          ) : (
            <DuplicateForm sourceSpaceId={d.space.id} targets={d.targets} />
          )}
        </Card>
      ) : null}
    </div>
  );
}
