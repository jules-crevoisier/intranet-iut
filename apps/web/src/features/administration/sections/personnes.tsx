import { Search } from "lucide-react";
import { inTenant, type ServerContext } from "@/server/context";
import { Card, Button, Dialog, DialogTrigger, EmptyState, Select, StatusBadge, TextArea, TextField } from "@/ui";
import { ajouterRattachement, basculerPersonne, creerPersonne, importerPersonnes, modifierPersonne, retirerRattachement } from "../actions";
import { DialogueModifier } from "../commun/DialogueModifier";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { un, type Recherche } from "../PageAdmin";
import { libellesNiveau, libellesRole } from "./commun";

const limite = 100;

export async function ContenuPersonnes(ctx: ServerContext, p: Recherche) {
  const q = un(p.q)?.trim() ?? "";
  const role = un(p.role);
  const dep = un(p.dep);
  const { users, total, noeuds } = await inTenant(ctx, async (tx) => {
    const filtreRole = role && role !== "tous" ? { role: role as "ADMIN" } : {};
    const filtreScope = dep && dep !== "tous" ? { scopeId: dep } : {};
    const where = {
      organizationId: ctx.organizationId,
      ...(q
        ? {
            OR: [
              { lastName: { contains: q, mode: "insensitive" as const } },
              { firstName: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(Object.keys(filtreRole).length || Object.keys(filtreScope).length ? { memberships: { some: { ...filtreRole, ...filtreScope } } } : {}),
    };
    const [users, total, noeuds] = await Promise.all([
      tx.user.findMany({
        where,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        take: limite,
        include: { memberships: { include: { scope: { select: { name: true, kind: true } } } }, teacherProfile: { select: { code: true } } },
      }),
      tx.user.count({ where }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, active: true }, select: { id: true, name: true, kind: true }, orderBy: { name: "asc" } }),
    ]);
    return { users, total, noeuds };
  });
  const optionsNoeud = noeuds.map((n) => ({ id: n.id, label: `${n.name} (${libellesNiveau[n.kind]})` }));
  const optionsRole = Object.entries(libellesRole).map(([id, label]) => ({ id, label }));
  return (
    <div className="flex flex-col gap-6">
      <form method="get" action="/administration/personnes" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Nom, prénom ou courriel" name="q" defaultValue={q} />
          <Select label="Rôle" name="role" options={[{ id: "tous", label: "Tous" }, ...optionsRole]} defaultSelectedKey={role ?? "tous"} />
          <Select label="Rattachement" name="dep" options={[{ id: "tous", label: "Tous" }, ...optionsNoeud]} defaultSelectedKey={dep ?? "tous"} />
        </div>
        <div>
          <Button type="submit">
            <Search aria-hidden className="size-4" />
            Rechercher
          </Button>
        </div>
      </form>
      <p role="status" className="text-fg-muted">
        {total} personne{total > 1 ? "s" : ""}
        {total > limite ? `, les ${limite} premières sont affichées : affinez la recherche.` : "."} Courriels fictifs de démonstration.
      </p>
      <Tableau
        legende="Annuaire des personnes"
        lignes={users}
        vide={<EmptyState title="Aucune personne" description="Aucun compte ne correspond à cette recherche." headingLevel={3} />}
        colonnes={[
          { id: "n", titre: "Nom", entete: true, cellule: (u) => `${u.lastName.toUpperCase()} ${u.firstName}${u.teacherProfile ? ` (${u.teacherProfile.code})` : ""}` },
          { id: "m", titre: "Courriel", cellule: (u) => u.email },
          {
            id: "r",
            titre: "Rattachements et rôles",
            cellule: (u) => (
              <ul className="flex flex-col gap-0.5">
                {u.memberships.map((m) => (
                  <li key={m.id}>
                    {m.scope.name} : {libellesRole[m.role] ?? m.role}
                  </li>
                ))}
              </ul>
            ),
          },
          { id: "e", titre: "État", cellule: (u) => (u.active ? <StatusBadge tone="success">Actif</StatusBadge> : <StatusBadge tone="neutral">Archivé</StatusBadge>) },
          {
            id: "a",
            titre: "Actions",
            cellule: (u) => (
              <div className="flex flex-wrap gap-2">
                <DialogueModifier ariaLabel={`Modifier la fiche de ${u.firstName} ${u.lastName}`} title={`Modifier ${u.firstName} ${u.lastName}`} action={modifierPersonne}>
                  <input type="hidden" name="id" value={u.id} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Prénom" name="prenom" isRequired defaultValue={u.firstName} />
                    <TextField label="Nom" name="nom" isRequired defaultValue={u.lastName} />
                  </div>
                  <TextField label="Courriel" name="email" type="email" isRequired defaultValue={u.email} />
                </DialogueModifier>
                <DialogTrigger>
                  <Button variant="secondary" aria-label={`Gérer les rattachements de ${u.firstName} ${u.lastName}`}>
                    Rattachements
                  </Button>
                  <Dialog title={`Rattachements de ${u.firstName} ${u.lastName}`} description="Une personne peut être rattachée à plusieurs départements, avec un rôle par rattachement." size="lg">
                    <ul className="flex flex-col gap-2">
                      {u.memberships.map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                          <span>
                            {m.scope.name} : {libellesRole[m.role] ?? m.role}
                          </span>
                          <ActionConfirmee
                            label="Retirer"
                            ariaLabel={`Retirer le rattachement ${m.scope.name}, ${libellesRole[m.role] ?? m.role}`}
                            title="Retirer ce rattachement ?"
                            description={`${u.firstName} ${u.lastName} perdra le rôle « ${libellesRole[m.role] ?? m.role} » sur ${m.scope.name}.`}
                            confirmLabel="Retirer"
                            action={retirerRattachement.bind(null, m.id)}
                          />
                        </li>
                      ))}
                    </ul>
                    <FormAction action={ajouterRattachement} submitLabel="Ajouter le rattachement">
                      <input type="hidden" name="userId" value={u.id} />
                      <Select label="Département ou composante" name="scopeId" isRequired options={optionsNoeud} />
                      <Select label="Rôle" name="role" isRequired options={optionsRole} />
                    </FormAction>
                  </Dialog>
                </DialogTrigger>
                {u.active ? (
                  <ActionConfirmee
                    label="Archiver"
                    ariaLabel={`Archiver le compte de ${u.firstName} ${u.lastName}`}
                    title="Archiver ce compte ?"
                    description="La personne ne pourra plus se connecter. Ses données sont conservées et le compte peut être réactivé."
                    confirmLabel="Archiver"
                    action={basculerPersonne.bind(null, u.id, false)}
                  />
                ) : (
                  <ActionConfirmee
                    label="Réactiver"
                    ariaLabel={`Réactiver le compte de ${u.firstName} ${u.lastName}`}
                    title="Réactiver ce compte ?"
                    description="La personne pourra de nouveau se connecter."
                    confirmLabel="Réactiver"
                    destructive={false}
                    action={basculerPersonne.bind(null, u.id, true)}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
      <Card title="Créer un compte" headingLevel={2}>
        <FormAction action={creerPersonne} submitLabel="Créer le compte">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Prénom" name="prenom" isRequired />
            <TextField label="Nom" name="nom" isRequired />
            <TextField label="Courriel" name="email" type="email" isRequired />
            <Select label="Rattachement" name="scopeId" isRequired options={optionsNoeud} />
            <Select label="Rôle" name="role" isRequired options={optionsRole} />
          </div>
        </FormAction>
      </Card>
      <Card title="Importer un annuaire" headingLevel={2}>
        <FormAction action={importerPersonnes} submitLabel="Vérifier le fichier" confirmLabel="Créer les comptes valides">
          <p className="max-w-3xl text-fg-muted">
            Une personne par ligne : prénom, nom, courriel, rôle (facultatif). Séparateur point-virgule, virgule ou tabulation ; l’en-tête est reconnu. Le premier envoi vérifie sans rien créer. 500 personnes au plus.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Rattachement des comptes" name="scopeId" isRequired options={optionsNoeud} />
            <Select label="Rôle par défaut (si la colonne est vide)" name="role" options={[{ id: "", label: "Aucun : le rôle est obligatoire dans le fichier" }, ...optionsRole]} defaultSelectedKey="" />
          </div>
          <TextArea label="Contenu du fichier" name="csv" rows={5} description="Collez les lignes ici, ou choisissez un fichier ci-dessous." />
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Ou fichier CSV</span>
            <input type="file" name="fichier" accept=".csv,.txt,text/csv,text/plain" className="min-h-11 rounded-md border border-border-input bg-surface px-3 py-2 md:min-h-[2.625rem]" />
          </label>
        </FormAction>
      </Card>
    </div>
  );
}
