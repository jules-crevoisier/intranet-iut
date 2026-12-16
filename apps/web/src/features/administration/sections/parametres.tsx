import { inTenant, type ServerContext } from "@/server/context";
import { Card, TextArea, TextField } from "@/ui";
import { enregistrerParametre } from "../actions";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { champsRegles, creneauxVersTexte, vocabulaireVersTexte, type Creneau } from "../parametres";

export async function ContenuParametres(ctx: ServerContext) {
  const { reglages, surcharges } = await inTenant(ctx, async (tx) => {
    const tous = await tx.organizationSetting.findMany({ where: { organizationId: ctx.organizationId }, include: { scope: { select: { name: true } } } });
    return {
      reglages: Object.fromEntries(tous.filter((s) => s.scopeId === ctx.organizationId).map((s) => [s.key, s.value])),
      surcharges: tous.filter((s) => s.scopeId !== ctx.organizationId).map((s) => ({ id: s.id, noeud: s.scope.name, cle: s.key, valeur: JSON.stringify(s.value) })),
    };
  });
  const creneaux = (Array.isArray(reglages.timeSlots) ? reglages.timeSlots : []) as unknown as Creneau[];
  const vocabulaire = (reglages.vocabulary ?? {}) as Record<string, string>;
  const regles = (reglages.rules ?? {}) as Record<string, number>;
  return (
    <div className="flex flex-col gap-6">
      <Card title="Grille de créneaux">
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer la grille">
          <input type="hidden" name="cle" value="timeSlots" />
          <TextArea
            label="Créneaux horaires"
            name="valeur"
            rows={6}
            defaultValue={creneauxVersTexte(creneaux)}
            description="Une ligne par créneau, au format « M1 08:00-09:30 ». Les créneaux ne doivent pas se chevaucher."
          />
        </FormAction>
      </Card>
      <Card title="Vocabulaire">
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer le vocabulaire">
          <input type="hidden" name="cle" value="vocabulary" />
          <TextArea
            label="Termes de l’établissement"
            name="valeur"
            rows={5}
            defaultValue={vocabulaireVersTexte(vocabulaire)}
            description="Une ligne par terme, au format « clé = terme affiché », par exemple « course = Ressource ». Les clés d’origine : department, group, course, period."
          />
        </FormAction>
      </Card>
      <Card title="Règles">
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer les règles">
          <input type="hidden" name="cle" value="rules" />
          <div className="grid gap-4 sm:grid-cols-2">
            {champsRegles.map((c) => (
              <TextField
                key={c.cle}
                label={c.libelle}
                name={c.cle}
                type="number"
                inputMode="numeric"
                isRequired
                defaultValue={String(regles[c.cle] ?? "")}
                description={`Entre ${c.min} et ${c.max}. ${c.aide}`.trim()}
              />
            ))}
          </div>
        </FormAction>
      </Card>
      <section aria-labelledby="surcharges" className="flex flex-col gap-3">
        <h2 id="surcharges" className="text-lg font-semibold">
          Paramètres propres à un sous-niveau
        </h2>
        <p className="max-w-3xl text-fg-muted">Lecture seule : ces surcharges priment sur les valeurs de l’établissement pour leur nœud.</p>
        <Tableau
          legende="Paramètres surchargés par un composante ou un département"
          lignes={surcharges}
          vide={<p className="p-6 text-center text-fg-subtle">Aucune surcharge : tous les nœuds appliquent les paramètres de l’établissement.</p>}
          colonnes={[
            { id: "n", titre: "Nœud", entete: true, cellule: (s) => s.noeud },
            { id: "c", titre: "Paramètre", cellule: (s) => s.cle },
            { id: "v", titre: "Valeur", cellule: (s) => <code className="text-sm break-words">{s.valeur}</code> },
          ]}
        />
      </section>
    </div>
  );
}
