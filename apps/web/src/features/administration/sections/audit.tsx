import { Download, Search } from "lucide-react";
import { inTenant, type ServerContext } from "@/server/context";
import { Button, EmptyState, LinkButton, Select, TextField } from "@/ui";
import { lireFiltreAudit } from "../audit-filtre";
import { Tableau } from "../commun/Tableau";
import type { Recherche } from "../PageAdmin";
import { formatInstant } from "./commun";

const libellesActions: Record<string, string> = {
  "module.enable": "Module activé",
  "module.disable": "Module désactivé",
  "organization.create": "Nœud de l’arbre créé",
  "organization.archive": "Nœud archivé",
  "organization.restore": "Nœud réactivé",
  "setting.update": "Paramètre modifié",
  "year.open": "Année ouverte par duplication",
  "calendar.create": "Période du calendrier ajoutée",
  "calendar.delete": "Période du calendrier supprimée",
  "group.create": "Groupe créé",
  "group.delete": "Groupe supprimé",
  "room.create": "Salle créée",
  "room.update": "Salle modifiée",
  "room.archive": "Salle archivée",
  "room.restore": "Salle réactivée",
  "room.booking.create": "Réservation de salle créée",
  "room.booking.cancel": "Réservation de salle annulée",
  "room.booking.validate": "Réservation de salle validée",
  "room.booking.refuse": "Réservation de salle refusée",
  "room.booking.cancel-series": "Série de réservations annulée",
  "room.booking.validate-series": "Série de réservations validée",
  "room.block.create": "Salle bloquée",
  "room.block.lift": "Blocage de salle levé",
  "room.sharing.update": "Règle de partage de salle modifiée",
  "site.create": "Site créé",
  "site.update": "Site modifié",
  "site.travel.update": "Temps de trajet enregistré",
  "site.travel.delete": "Temps de trajet supprimé",
  "setting.restore": "Version d’un paramètre rétablie",
  "integration.create": "Connecteur ajouté",
  "integration.update": "Connecteur modifié",
  "integration.delete": "Connecteur supprimé",
  "audit.export": "Journal d’audit exporté",
  "membership.add": "Rattachement ajouté",
  "membership.remove": "Rattachement retiré",
  "user.archive": "Compte archivé",
  "user.restore": "Compte réactivé",
  "constraint.decide": "Décision sur une contrainte",
  "timetable.publish": "Emploi du temps publié",
  "loan.validate": "Prêt de matériel validé",
};

/** Intitulé lisible d'une action, toujours suivi de son code technique. */
export function libelleAction(code: string): string {
  return libellesActions[code] ? `${libellesActions[code]} (${code})` : code;
}

const parPage = 100;

export async function ContenuAudit(ctx: ServerContext, p: Recherche) {
  const { action, entite, du, au, condition } = lireFiltreAudit(p);
  const { lignes, types, total } = await inTenant(ctx, async (tx) => {
    const where = { organizationId: ctx.organizationId, ...condition };
    const [lignes, total, types] = await Promise.all([
      tx.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: parPage, include: { actor: { select: { firstName: true, lastName: true } } } }),
      tx.auditLog.count({ where }),
      tx.auditLog.findMany({ where: { organizationId: ctx.organizationId }, distinct: ["entityType"], select: { entityType: true } }),
    ]);
    return { lignes, total, types: types.map((t) => t.entityType).sort() };
  });
  const exportHref = `/administration/audit/export?${new URLSearchParams({ ...(action ? { action } : {}), ...(entite && entite !== "tous" ? { entite } : {}), ...(du ? { du } : {}), ...(au ? { au } : {}) }).toString()}`;
  return (
    <div className="flex flex-col gap-6">
      <form method="get" action="/administration/audit" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="Action contient" name="action" defaultValue={action} description="Par exemple : module, room, group." />
          <Select label="Type d’objet" name="entite" options={[{ id: "tous", label: "Tous" }, ...types.map((t) => ({ id: t, label: t }))]} defaultSelectedKey={entite ?? "tous"} />
          <TextField label="Du" name="du" type="date" defaultValue={du} />
          <TextField label="Au" name="au" type="date" defaultValue={au} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">
            <Search aria-hidden className="size-4" />
            Filtrer
          </Button>
          <LinkButton href={exportHref} download>
            <Download aria-hidden className="size-4" />
            Exporter en CSV
          </LinkButton>
        </div>
      </form>
      <p role="status" className="text-fg-muted">
        {total} entrée{total > 1 ? "s" : ""} correspondant aux filtres
        {total > parPage ? `, les ${parPage} plus récentes sont affichées ; l’export CSV contient toutes les entrées filtrées.` : "."}
      </p>
      <Tableau
        legende="Journal d’audit"
        lignes={lignes}
        vide={<EmptyState title="Aucune entrée pour ces filtres" description="Élargissez la période ou retirez un filtre." headingLevel={3} />}
        colonnes={[
          { id: "date", titre: "Date", entete: true, cellule: (a) => formatInstant(a.createdAt) },
          { id: "acteur", titre: "Acteur", cellule: (a) => (a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : "Système") },
          { id: "action", titre: "Action", cellule: (a) => libelleAction(a.action) },
          { id: "objet", titre: "Objet", cellule: (a) => a.entityType },
          { id: "detail", titre: "Détail", cellule: (a) => (a.details && Object.keys(a.details as object).length ? <code className="text-sm break-words">{JSON.stringify(a.details)}</code> : "Aucun") },
        ]}
      />
    </div>
  );
}
