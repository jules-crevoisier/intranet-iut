import { getContext } from "@/server/context";
import { seesDrafts, versionLabels } from "./access";
import { Card, Link, PageHeader, StatusBadge } from "@/ui";
import { Denied, Missing } from "./Denied";
import { DuplicateForm } from "./DuplicateForm";
import { getSpace } from "./queries";
import { SpaceStatusActions } from "./SpaceStatusActions";

export async function VersionsPage({ params }: { params: Promise<{ spaceId: string }> }) {
  const { spaceId } = await params;
  const ctx = await getContext();
  const res = await getSpace(ctx, spaceId);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing what="Cet espace de cours" />;
  const d = res.data;
  const isTeam = seesDrafts(d.relation);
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
                {d.copies.some((c) => c.spaceId === v.spaceId) ? " : dupliquée depuis cette version" : ""}
                {d.source?.spaceId === v.spaceId ? " : version dont celle-ci est issue" : ""}
              </span>
              <StatusBadge tone={v.status === "ACTIVE" ? "success" : v.status === "ARCHIVEE" ? "neutral" : "info"}>{versionLabels[v.status]}</StatusBadge>
            </li>
          ))}
        </ul>
        <p className="text-sm text-fg-muted">
          Le statut de chaque version (active, archivée, à venir) est enregistré sur son espace de cours : les versions archivées restent lisibles par leurs auteurs et par les étudiants de l’époque.
        </p>
      </Card>
      {d.canManage && d.status !== "ARCHIVEE" ? (
        <Card title={d.status === "A_VENIR" ? "Passer à cette année" : "Archiver cette version"}>
          <SpaceStatusActions spaceId={d.space.id} status={d.status} yearLabel={d.course.yearLabel} />
        </Card>
      ) : null}
      {isTeam ? (
        <Card title="Dupliquer vers une année plus récente">
          <DuplicateForm sourceSpaceId={d.space.id} targets={d.targets} />
        </Card>
      ) : null}
    </div>
  );
}
