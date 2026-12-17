import { CATEGORIES } from "./categories";
import { ymdDe } from "./dates-form";
import { inTenant, type ServerContext } from "@/server/context";
import { ActionConfirmee } from "@/features/administration/commun/ActionConfirmee";
import { FormAction } from "@/features/administration/commun/FormAction";
import { Tableau } from "@/features/administration/commun/Tableau";
import { un, type Recherche } from "@/features/administration/PageAdmin";
import { parisParts } from "@/features/emploi-du-temps/dates";
import { Card, Checkbox, EmptyState, LinkButton, Select, StatusBadge, TextArea, TextField } from "@/ui";
import { creerAnnonce, epinglerAnnonce, modifierAnnonce, supprimerAnnonce } from "./actions";
import { AudienceChamps } from "./AudienceChamps";
import { BoutonAction } from "./BoutonAction";
import { GroupesCibles } from "./GroupesCibles";
import { ROLES_DB } from "./validation";

const libelleRole = new Map<string, string>(ROLES_DB.map((r) => [r.id, r.label]));

export async function ContenuAnnonces(ctx: ServerContext, p: Recherche) {
  const modifierId = un(p.modifier);
  const { annonces, noeuds, groupes } = await inTenant(ctx, async (tx) => ({
    groupes: await tx.group.findMany({
      where: { organizationId: ctx.organizationId, academicYear: { current: true } },
      select: { id: true, name: true, kind: true, program: { select: { name: true } }, _count: { select: { enrollments: true } } },
      orderBy: [{ program: { name: "asc" } }, { kind: "asc" }, { name: "asc" }],
    }),
    annonces: await tx.announcement.findMany({ where: { organizationId: ctx.organizationId }, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }] }),
    noeuds: await tx.organization.findMany({ where: { organizationId: ctx.organizationId, active: true }, select: { id: true, name: true, kind: true }, orderBy: { name: "asc" } }),
  }));
  const nomGroupe = new Map(groupes.map((g) => [g.id, g.name]));
  const nomNoeud = new Map(noeuds.map((n) => [n.id, n.name]));
  const edition = modifierId ? annonces.find((a) => a.id === modifierId) : undefined;
  const maintenant = new Date();
  const auj = parisParts(maintenant).ymd;
  const etat = (a: (typeof annonces)[number]) => {
    if (a.expiresAt && a.expiresAt <= maintenant) return { ton: "neutral" as const, label: "Expirée" };
    if (a.publishedAt > maintenant) return { ton: "info" as const, label: "Programmée" };
    return { ton: "success" as const, label: "Publiée" };
  };
  const portees = [{ id: "tous", label: "Tout l’établissement" }, ...noeuds.filter((n) => n.kind !== "ETABLISSEMENT").map((n) => ({ id: n.id, label: n.name }))];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="liste-annonces" className="flex flex-col gap-3">
        <h2 id="liste-annonces" className="text-lg font-semibold">
          Annonces ({annonces.length})
        </h2>
        <Tableau
          legende="Annonces de l’établissement"
          lignes={annonces}
          vide={<EmptyState title="Aucune annonce" description="Rédigez la première annonce avec le formulaire ci-dessous." headingLevel={3} />}
          colonnes={[
            { id: "t", titre: "Titre", entete: true, cellule: (a) => <span className="font-medium">{a.title}</span> },
            { id: "e", titre: "État", cellule: (a) => <StatusBadge tone={etat(a).ton}>{etat(a).label}</StatusBadge> },
            { id: "pin", titre: "Épinglée", cellule: (a) => (a.pinned ? "Oui" : "Non") },
            { id: "s", titre: "Émetteur", cellule: (a) => a.authorLabel },
            { id: "d", titre: "Publication", cellule: (a) => `${ymdDe(a.publishedAt)}${a.expiresAt ? `, jusqu’au ${ymdDe(a.expiresAt)}` : ""}` },
            { id: "p", titre: "Public", cellule: (a) => (a.audience.length ? a.audience.map((r) => libelleRole.get(r) ?? r).join(", ") : "Tout le monde") },
            { id: "g", titre: "Groupes ciblés", cellule: (a) => (a.groupIds.length ? a.groupIds.map((g) => nomGroupe.get(g) ?? "Groupe archivé").join(", ") : "Aucun ciblage") },
            { id: "o", titre: "Périmètre", cellule: (a) => (a.scopeId ? (nomNoeud.get(a.scopeId) ?? "Nœud archivé") : "Tout l’établissement") },
            {
              id: "a",
              titre: "Actions",
              cellule: (a) => (
                <div className="flex flex-wrap gap-2">
                  <LinkButton href={`/administration/annonces?modifier=${a.id}#formulaire-annonce`} variant="secondary" aria-label={`Modifier l’annonce ${a.title}`}>
                    Modifier
                  </LinkButton>
                  <BoutonAction
                    label={a.pinned ? "Désépingler" : "Épingler"}
                    ariaLabel={`${a.pinned ? "Désépingler" : "Épingler"} l’annonce ${a.title}`}
                    action={epinglerAnnonce.bind(null, a.id, !a.pinned)}
                  />
                  <ActionConfirmee
                    label="Supprimer"
                    ariaLabel={`Supprimer l’annonce ${a.title}`}
                    title={`Supprimer « ${a.title} » ?`}
                    description="L’annonce disparaît définitivement de l’accueil et des actualités. Cette action est irréversible."
                    confirmLabel="Supprimer"
                    action={supprimerAnnonce.bind(null, a.id)}
                  />
                </div>
              ),
            },
          ]}
        />
      </section>
      <div id="formulaire-annonce">
        <Card
          title={edition ? `Modifier l’annonce « ${edition.title} »` : "Nouvelle annonce"}
          actions={edition ? <LinkButton href="/administration/annonces" variant="ghost">Annuler la modification</LinkButton> : undefined}
        >
          {modifierId && !edition ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger-fg">Cette annonce n’existe plus.</p> : null}
          <FormAction key={edition?.id ?? "nouvelle"} action={edition ? modifierAnnonce : creerAnnonce} submitLabel={edition ? "Enregistrer les modifications" : "Publier l’annonce"}>
            {edition ? <input type="hidden" name="id" value={edition.id} /> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Titre" name="title" isRequired defaultValue={edition?.title} className="sm:col-span-2" />
              <TextField label="Service émetteur" name="authorLabel" isRequired defaultValue={edition?.authorLabel} description="Par exemple « Scolarité » ou « Direction des études »." />
              <Select label="Catégorie" name="category" defaultSelectedKey={edition?.category ?? "GENERAL"} options={CATEGORIES.map((c) => ({ id: c.id, label: c.label }))} />
              <TextField label="Mots-clés" name="tags" defaultValue={edition?.tags?.join(", ")} description="Séparés par des virgules, six au plus (par exemple « bde, stage »). Chacun peut suivre un mot-clé." />
              <Select label="Périmètre" name="scopeId" defaultSelectedKey={edition?.scopeId ?? "tous"} options={portees} />
              <TextField label="Date de publication" name="publieLe" type="date" defaultValue={edition ? ymdDe(edition.publishedAt, true) : undefined} description={`Vide : publiée maintenant (${auj}).`} />
              <TextField label="Fin d’affichage" name="expireLe" type="date" defaultValue={edition?.expiresAt ? ymdDe(edition.expiresAt, true) : undefined} description="Vide : affichée jusqu’à suppression." />
            </div>
            <TextArea
              label="Texte"
              name="body"
              rows={8}
              isRequired
              defaultValue={edition?.body}
              description="Séparez les paragraphes par une ligne vide."
            />
            <AudienceChamps valeur={edition?.audience} />
            <GroupesCibles
              groupes={groupes.map((g) => ({ id: g.id, label: `${g.program.name} : ${g.name} (${g._count.enrollments} inscrits)` }))}
              valeur={edition?.groupIds}
            />
            <Checkbox name="pinned" defaultSelected={edition?.pinned ?? false} description="L’annonce reste en tête de l’accueil et des actualités.">
              Épingler cette annonce
            </Checkbox>
          </FormAction>
        </Card>
      </div>
    </div>
  );
}
