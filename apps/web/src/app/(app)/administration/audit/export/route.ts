import { lireFiltreAudit, construireCsv } from "@/features/administration/audit-filtre";
import { ecrireAudit } from "@/features/administration/commun/audit";
import { peutAcceder } from "@/features/administration/droits";
import { dateParis } from "@/features/salles/temps";
import { getModule } from "@/modules/registry";
import { getContext, inTenant } from "@/server/context";
import { getEnabledModuleIds } from "@/server/modules";

/** Plafond de lignes d'un export : au-delà, affiner la période. */
const LIMITE = 50000;

/** Export CSV du journal d'audit, avec les filtres de l'écran (action, objet, du, au). Réservé aux rôles autorisés sur la section Journal d'audit. */
export async function GET(request: Request): Promise<Response> {
  if (!getModule("administration").enabled) return new Response("Module indisponible.", { status: 404 });
  const ctx = await getContext();
  if (!(await getEnabledModuleIds()).includes("administration")) return new Response("Module indisponible.", { status: 404 });
  if (!peutAcceder(ctx.role, "audit")) return new Response("Votre rôle ne permet pas d’exporter le journal d’audit.", { status: 403 });

  const filtre = lireFiltreAudit(Object.fromEntries(new URL(request.url).searchParams));
  const lignes = await inTenant(ctx, async (tx) => {
    const l = await tx.auditLog.findMany({
      where: { organizationId: ctx.organizationId, ...filtre.condition },
      orderBy: { createdAt: "desc" },
      take: LIMITE + 1,
      include: { actor: { select: { firstName: true, lastName: true } } },
    });
    // L'export lui-même est une action sensible : il est tracé (filtres et nombre de lignes, jamais le contenu).
    await ecrireAudit(tx, ctx, "audit.export", "AuditLog", null, {
      action: filtre.action || null,
      entite: filtre.entite && filtre.entite !== "tous" ? filtre.entite : null,
      du: filtre.du ?? null,
      au: filtre.au ?? null,
      lignes: Math.min(l.length, LIMITE),
    });
    return l;
  });
  const tronque = lignes.length > LIMITE;
  const csv = construireCsv(
    ["Date (heure de Paris)", "Acteur", "Action", "Type d’objet", "Identifiant de l’objet", "Détail"],
    lignes.slice(0, LIMITE).map((a) => [
      new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "medium" }).format(a.createdAt),
      a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : "Système",
      a.action,
      a.entityType,
      a.entityId ?? "",
      a.details && Object.keys(a.details as object).length ? JSON.stringify(a.details) : "",
    ]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="journal-audit-${dateParis(new Date())}.csv"`,
      "Cache-Control": "no-store",
      ...(tronque ? { "X-Export-Tronque": `Limité à ${LIMITE} lignes` } : {}),
    },
  });
}
