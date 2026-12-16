import { Link, Card } from "@/ui";
import { inTenant, type ServerContext } from "@/server/context";
import { Tableau } from "../commun/Tableau";
import { libellesModule, modulesOrdonnes } from "../modules-etat";
import { formatInstant } from "./commun";
import { libelleAction } from "./audit";

export async function ContenuTableau(ctx: ServerContext) {
  const o = ctx.organizationId;
  const d = await inTenant(ctx, async (tx) => {
    const [comptes, annees, salles, modules, noeuds, audit, connecteursActifs, connecteursTotal] = await Promise.all([
      tx.user.count({ where: { organizationId: o, active: true } }),
      tx.academicYear.count({ where: { organizationId: o } }),
      tx.room.count({ where: { organizationId: o, active: true } }),
      tx.organizationModule.findMany({ where: { organizationId: o, scopeId: o }, select: { module: true, enabled: true } }),
      tx.organization.count({ where: { organizationId: o, active: true } }),
      tx.auditLog.findMany({ where: { organizationId: o }, orderBy: { createdAt: "desc" }, take: 6, include: { actor: { select: { firstName: true, lastName: true } } } }),
      tx.integrationConnector.count({ where: { organizationId: o, enabled: true } }),
      tx.integrationConnector.count({ where: { organizationId: o } }),
    ]);
    return { comptes, annees, salles, modules, noeuds, audit, connecteursActifs, connecteursTotal };
  });
  const actifs = modulesOrdonnes.filter((m) => d.modules.find((x) => x.module === m)?.enabled).length;
  const chiffres = [
    ["Modules activés pour l’établissement", `${actifs} sur ${modulesOrdonnes.length}`],
    ["Comptes actifs", String(d.comptes)],
    ["Nœuds actifs de l’arbre (établissement, composantes, départements)", String(d.noeuds)],
    ["Années universitaires", String(d.annees)],
    ["Salles actives", String(d.salles)],
    ["Connecteurs activés", `${d.connecteursActifs} sur ${d.connecteursTotal} enregistré${d.connecteursTotal > 1 ? "s" : ""}`],
  ];
  return (
    <div className="flex flex-col gap-6">
      <Card title="Vue d’ensemble">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {chiffres.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
              <dt className="text-fg-muted">{k}</dt>
              <dd className="text-lg font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <section aria-labelledby="recent" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="recent" className="text-lg font-semibold">
            Dernières actions
          </h2>
          <Link href="/administration/audit">Voir tout le journal</Link>
        </div>
        <Tableau
          legende="Dernières entrées du journal d’audit"
          lignes={d.audit}
          colonnes={[
            { id: "date", titre: "Date", entete: true, cellule: (a) => formatInstant(a.createdAt) },
            { id: "acteur", titre: "Acteur", cellule: (a) => (a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : "Système") },
            { id: "action", titre: "Action", cellule: (a) => libelleAction(a.action) },
          ]}
        />
      </section>
      <Card title="Remarque sur les modules">
        <p className="text-fg-muted">
          L’écran « Établissement et modules » affiche l’état enregistré en base ({modulesOrdonnes.map((m) => libellesModule[m]).slice(0, 3).join(", ")}…). La navigation de l’application lit encore le registre statique : activer ou désactiver un module ici n’en retire pas encore l’entrée du menu.
        </p>
      </Card>
    </div>
  );
}
