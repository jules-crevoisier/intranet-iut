import { connection } from "next/server";
import { getContext, inTenant } from "@/server/context";
import { getPage } from "@/features/cours/queries";

/** Télécharge une pièce jointe de cours, si la page qui la porte est visible pour l'utilisateur. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const ctx = await getContext();
  const att = await inTenant(ctx, (tx) =>
    tx.attachment.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: { fileName: true, mimeType: true, data: true, spaceId: true, pageId: true },
    }),
  );
  if (!att || !att.pageId || !att.data) return new Response("Fichier introuvable.", { status: 404 });
  const vue = await getPage(ctx, att.spaceId, att.pageId);
  if (vue.kind !== "ok" || !vue.page.attachments.some((a) => a.id === id)) return new Response("Fichier introuvable.", { status: 404 });
  const nom = encodeURIComponent(att.fileName);
  return new Response(new Uint8Array(att.data), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Disposition": `attachment; filename*=UTF-8''${nom}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
