import { Card, StatusBadge } from "@/ui";
import { Tableau } from "../commun/Tableau";
import { connecteurs, type Champ } from "../integrations";

const libellesType: Record<Champ["type"], string> = { texte: "Texte", url: "Adresse", secret: "Secret chiffré", choix: "Choix", fichier: "Fichier" };

export async function ContenuIntegrations() {
  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-3xl rounded-md bg-surface-muted px-4 py-3 text-fg-muted">
        Les connecteurs ci-dessous sont prévus mais aucun n’est encore branché : leur configuration sera enregistrée ici, avec des identifiants chiffrés et jamais réaffichés.
      </div>
      <section aria-labelledby="synthese" className="flex flex-col gap-3">
        <h2 id="synthese" className="text-lg font-semibold">
          Connecteurs prévus
        </h2>
        <Tableau
          legende="Connecteurs prévus et état"
          lignes={connecteurs}
          colonnes={[
            { id: "n", titre: "Connecteur", entete: true, cellule: (c) => c.nom },
            { id: "f", titre: "Famille", cellule: (c) => c.famille },
            { id: "d", titre: "Direction", cellule: (c) => c.direction },
            { id: "e", titre: "État", cellule: () => <StatusBadge tone="neutral">Non configuré</StatusBadge> },
          ]}
        />
      </section>
      <section aria-labelledby="champs" className="flex flex-col gap-4">
        <h2 id="champs" className="text-lg font-semibold">
          Champs de configuration par connecteur
        </h2>
        {connecteurs.map((c) => (
          <Card key={c.id} title={c.nom} headingLevel={3}>
            <p className="text-fg-muted">{c.description}</p>
            <Tableau
              legende={`Champs de configuration de ${c.nom}`}
              lignes={c.champs.map((champ, i) => ({ ...champ, id: `${c.id}-${i}` }))}
              colonnes={[
                { id: "l", titre: "Champ", entete: true, cellule: (x) => x.libelle },
                { id: "t", titre: "Type", cellule: (x) => libellesType[x.type] },
                { id: "a", titre: "Précisions", cellule: (x) => x.aide ?? "Aucune" },
              ]}
            />
          </Card>
        ))}
      </section>
    </div>
  );
}
