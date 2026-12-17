import { Lock } from "lucide-react";
import { getContext } from "@/server/context";
import { EmptyState, LinkButton, PageHeader } from "@/ui";
import { Denied, Missing } from "./Denied";
import { Editor } from "./Editor";
import { dateToParisLocal } from "./format";
import { getPage } from "./queries";

export async function EditorPage({ params }: { params: Promise<{ spaceId: string; pageId: string }> }) {
  const { spaceId, pageId } = await params;
  const ctx = await getContext();
  const res = await getPage(ctx, spaceId, pageId);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing />;
  const { space, page, audienceOptions } = res;
  const readHref = `/cours/${spaceId}/${pageId}`;

  if (!space.canManage) {
    const archived = space.status === "ARCHIVEE";
    return (
      <>
      <h1 className="sr-only">Modifier une page de cours</h1>
      <EmptyState
        icon={Lock}
        title={archived ? "Cette version est archivée" : "Modification réservée à l’équipe de la matière et au pilotage du département"}
        description={
          archived
            ? `La version ${space.course.yearLabel} n’est plus modifiable. Dupliquez-la vers l’année en cours pour la réutiliser.`
            : "Seuls les enseignants rattachés à cette matière, le responsable de formation et le chef de département peuvent modifier ses pages."
        }
        action={<LinkButton href={readHref}>Lire la page</LinkButton>}
      />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Modifier : ${page.title}`}
        description={`${space.course.code} ${space.course.title}, année ${space.course.yearLabel}`}
        breadcrumbs={[
          { label: "Cours", href: "/cours" },
          { label: space.course.code, href: `/cours/${spaceId}` },
          { label: page.title, href: readHref },
          { label: "Modifier", href: `${readHref}/editer` },
        ]}
      />
      <Editor
        spaceId={spaceId}
        pageId={pageId}
        readHref={readHref}
        initial={{
          title: page.title,
          contentMd: page.contentMd,
          published: page.published,
          visibility: page.visibility,
          version: page.version,
          publishAt: page.publishAt ? dateToParisLocal(page.publishAt) : "",
          audienceDepartmentIds: page.audienceDepartmentIds,
          audienceGroupIds: page.audienceGroupIds,
        }}
        audienceOptions={audienceOptions ?? { departments: [], groups: [] }}
      />
    </div>
  );
}
