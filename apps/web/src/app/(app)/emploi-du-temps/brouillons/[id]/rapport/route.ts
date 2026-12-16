import { getContext } from "@/server/context";
import { reportToCsv } from "@/features/emploi-du-temps/report-csv";
import { isManager, loadDraft } from "@/features/emploi-du-temps/queries";

/** Rapport de vérification au format CSV (en-têtes, séparateur point-virgule). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getContext();
  if (!isManager(ctx)) return new Response("Réservé au responsable de l’emploi du temps.", { status: 403 });
  const { id } = await params;
  const draft = await loadDraft(ctx, id);
  if (!draft) return new Response("Brouillon introuvable.", { status: 404 });
  return new Response(reportToCsv(draft.report), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rapport-verification-v${draft.version}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
