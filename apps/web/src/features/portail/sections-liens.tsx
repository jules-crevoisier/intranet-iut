import { inTenant, type ServerContext } from "@/server/context";
import { ActionConfirmee } from "@/features/administration/commun/ActionConfirmee";
import { FormAction } from "@/features/administration/commun/FormAction";
import { Tableau } from "@/features/administration/commun/Tableau";
import { un, type Recherche } from "@/features/administration/PageAdmin";
import { Card, EmptyState, LinkButton, TextField } from "@/ui";
import { creerLien, deplacerLien, modifierLien, supprimerLien } from "./actions";
import { AudienceChamps } from "./AudienceChamps";
import { BoutonAction } from "./BoutonAction";
import { ROLES_DB } from "./validation";

const libelleRole = new Map<string, string>(ROLES_DB.map((r) => [r.id, r.label]));

export async function ContenuLiens(ctx: ServerContext, p: Recherche) {
  const modifierId = un(p.modifier);
  const liens = await inTenant(ctx, (tx) =>
    tx.quickLink.findMany({ where: { organizationId: ctx.organizationId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
  );
  const edition = modifierId ? liens.find((l) => l.id === modifierId) : undefined;
  const dernier = liens.length - 1;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="liste-liens" className="flex flex-col gap-3">
        <h2 id="liste-liens" className="text-lg font-semibold">
          Liens rapides ({liens.length})
        </h2>
        <p className="text-fg-muted">L’ordre ci-dessous est celui de l’accueil.</p>
        <Tableau
          legende="Liens rapides de l’accueil"
          lignes={liens}
          vide={<EmptyState title="Aucun lien rapide" description="Ajoutez le premier avec le formulaire ci-dessous." headingLevel={3} />}
          colonnes={[
            { id: "n", titre: "Rang", cellule: (l) => liens.indexOf(l) + 1, alignDroite: true },
            { id: "l", titre: "Intitulé", entete: true, cellule: (l) => <span className="font-medium">{l.label}</span> },
            { id: "u", titre: "Adresse", cellule: (l) => <span className="break-all">{l.url}</span> },
            { id: "d", titre: "Description", cellule: (l) => l.description ?? "Aucune" },
            { id: "p", titre: "Public", cellule: (l) => (l.audience.length ? l.audience.map((r) => libelleRole.get(r) ?? r).join(", ") : "Tout le monde") },
            {
              id: "a",
              titre: "Actions",
              cellule: (l) => {
                const i = liens.indexOf(l);
                return (
                  <div className="flex flex-wrap gap-2">
                    <BoutonAction label="Monter" ariaLabel={`Monter le lien ${l.label}`} action={deplacerLien.bind(null, l.id, "haut")} isDisabled={i === 0} />
                    <BoutonAction label="Descendre" ariaLabel={`Descendre le lien ${l.label}`} action={deplacerLien.bind(null, l.id, "bas")} isDisabled={i === dernier} />
                    <LinkButton href={`/administration/liens?modifier=${l.id}#formulaire-lien`} variant="secondary" aria-label={`Modifier le lien ${l.label}`}>
                      Modifier
                    </LinkButton>
                    <ActionConfirmee
                      label="Supprimer"
                      ariaLabel={`Supprimer le lien ${l.label}`}
                      title={`Supprimer le lien « ${l.label} » ?`}
                      description="Le lien disparaît de l’accueil. Cette action est irréversible."
                      confirmLabel="Supprimer"
                      action={supprimerLien.bind(null, l.id)}
                    />
                  </div>
                );
              },
            },
          ]}
        />
      </section>
      <div id="formulaire-lien">
        <Card
          title={edition ? `Modifier le lien « ${edition.label} »` : "Nouveau lien rapide"}
          actions={edition ? <LinkButton href="/administration/liens" variant="ghost">Annuler la modification</LinkButton> : undefined}
        >
          {modifierId && !edition ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger-fg">Ce lien n’existe plus.</p> : null}
          <FormAction key={edition?.id ?? "nouveau"} action={edition ? modifierLien : creerLien} submitLabel={edition ? "Enregistrer les modifications" : "Ajouter le lien"}>
            {edition ? <input type="hidden" name="id" value={edition.id} /> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Intitulé" name="label" isRequired defaultValue={edition?.label} />
              <TextField label="Adresse" name="url" isRequired defaultValue={edition?.url} description="https://… pour un outil externe, « / » pour une page de ce site." />
              <TextField label="Description" name="description" defaultValue={edition?.description ?? undefined} description="Facultative, 120 caractères au plus." className="sm:col-span-2" />
            </div>
            <AudienceChamps valeur={edition?.audience} />
          </FormAction>
        </Card>
      </div>
    </div>
  );
}
