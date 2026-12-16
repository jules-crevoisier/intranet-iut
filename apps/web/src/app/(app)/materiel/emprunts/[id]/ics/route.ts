import { getContext, inTenant } from "@/server/context";
import { isManager } from "@/features/materiel/access";
import { buildIcs } from "@/features/materiel/ics";
import { placeOf, ROOM_SELECT } from "@/features/materiel/place";
import { describeProject } from "@/features/materiel/project";
import { loanCode } from "@/features/materiel/states";
import { formatDateTime } from "@/features/materiel/tz";

/** Export iCalendar d'un emprunt : dates absolues, lieu de retrait, lien vers le détail. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getContext();
  const data = await inTenant(ctx, async (tx) => {
    const loan = await tx.loan.findFirst({
      where: { id, organizationId: ctx.organizationId, ...(isManager(ctx) ? {} : { borrowerId: ctx.userId }) },
      include: { items: { include: { item: { select: { label: true, inventoryNumber: true } } } }, pickupRoom: ROOM_SELECT },
    });
    return loan;
  });
  if (!data) return new Response("Emprunt introuvable.", { status: 404 });
  const loan = data;
  const place = placeOf(loan).label;
  if (loan.status === "REFUSE" || loan.status === "ANNULE") return new Response("Cet emprunt est refusé ou annulé : il n’a pas d’événement d’agenda.", { status: 409 });
  const origin = new URL(request.url).origin;
  const names = loan.items.map((i) => i.item.label).join(", ");
  const ics = buildIcs([
    {
      uid: `${loan.id}@nexus-materiel`,
      stamp: loan.updatedAt,
      start: loan.plannedStart,
      end: loan.plannedEnd,
      summary: `Emprunt de matériel : ${names}`,
      description: [
        `Retrait : ${formatDateTime(loan.plannedStart, "Europe/Paris", true)}`,
        `Retour : ${formatDateTime(loan.plannedEnd, "Europe/Paris", true)}`,
        `Code de retrait : ${loanCode(loan.id)}`,
        `Projet : ${describeProject(loan.projectKind, loan.projectReason)}`,
        loan.status === "DEMANDE" ? "Demande en attente de validation." : "",
      ]
        .filter(Boolean)
        .join("\n"),
      location: place,
      url: `${origin}/materiel/emprunts/${loan.id}`,
    },
  ]);
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="emprunt-${loanCode(loan.id).toLowerCase()}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
