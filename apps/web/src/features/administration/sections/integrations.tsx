import { inTenant, type ServerContext } from "@/server/context";
import { Card, Checkbox, StatusBadge, TextArea, TextField } from "@/ui";
import { enregistrerConnexion, creerConnecteur, enregistrerConnecteur, supprimerConnecteur } from "../actions";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { configVersTexte, connecteurs, libellesStatutIntegration, libellesTypeIntegration } from "../integrations";
import { formatInstant } from "./commun";

const tonStatut = { INACTIF: "neutral", ACTIF: "success", EN_ERREUR: "danger" } as const;

export async function ContenuIntegrations(ctx: ServerContext) {
  const existants = await inTenant(ctx, (tx) =>
    tx.integrationConnector.findMany({ where: { organizationId: ctx.organizationId }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
  );
  const reglage = await inTenant(ctx, (tx) => tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, key: "auth.sso" }, select: { value: true } }));
  const sso = (reglage?.value ?? {}) as { cas?: { url?: string }; oidc?: { issuer?: string; clientId?: string; portees?: string }; creationAuto?: boolean };
  const modeSso = process.env.AUTH_MODE === "sso";
  const modeleDe = (c: (typeof existants)[number]) => connecteurs.find((m) => m.nom === c.name && m.type === c.kind);
  const disponibles = connecteurs.filter((m) => !existants.some((c) => c.name === m.nom && c.kind === m.type));
  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-3xl rounded-md bg-surface-muted px-4 py-3 text-fg-muted">
        La configuration est enregistrée ici, mais aucun connecteur n’appelle encore de service externe. Aucun secret n’est stocké : indiquez seulement la référence du secret (nom de
        variable d’environnement ou identifiant de coffre), qui n’est jamais réaffichée dans le journal.
      </div>

      <Card title="Connexion des utilisateurs" headingLevel={2} actions={<StatusBadge tone={modeSso ? "success" : "neutral"}>{modeSso ? "Connexion réelle active" : "Mode démonstration"}</StatusBadge>}>
        <p className="max-w-3xl text-fg-muted">
          Renseignez le CAS (protocole 3) et/ou un fournisseur OpenID Connect de l’établissement. {modeSso ? "" : "Le mode démonstration reste actif tant que la variable AUTH_MODE n’est pas « sso » sur l’hébergement : ces réglages sont prêts mais sans effet. "}
          Le secret client OpenID Connect se définit uniquement dans la variable OIDC_CLIENT_SECRET de l’hébergement. Pensez à déclarer l’adresse de Nexus comme service autorisé chez le fournisseur.
        </p>
        <FormAction action={enregistrerConnexion} submitLabel="Enregistrer les réglages de connexion">
          <TextField label="Adresse du CAS" name="casUrl" defaultValue={sso.cas?.url ?? ""} description="Exemple : https://cas.exemple.fr/cas. Laisser vide pour ne pas proposer le CAS." />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Fournisseur OpenID Connect (adresse)" name="oidcIssuer" defaultValue={sso.oidc?.issuer ?? ""} />
            <TextField label="Identifiant client OpenID Connect" name="oidcClientId" defaultValue={sso.oidc?.clientId ?? ""} />
          </div>
          <TextField label="Portées OpenID Connect" name="oidcPortees" defaultValue={sso.oidc?.portees ?? "openid profile email"} />
          <Checkbox name="creationAuto" value="1" defaultSelected={sso.creationAuto ?? false}>
            Créer automatiquement les comptes étudiants et enseignants à la première connexion (selon l’affiliation ; le personnel administratif reste à créer par un administrateur)
          </Checkbox>
        </FormAction>
      </Card>

      <section aria-labelledby="synthese" className="flex flex-col gap-3">
        <h2 id="synthese" className="text-lg font-semibold">
          Connecteurs de l’établissement
        </h2>
        <Tableau
          legende="Connecteurs enregistrés et état"
          lignes={existants}
          vide={<p className="p-6 text-center text-fg-subtle">Aucun connecteur enregistré. Ajoutez-en un depuis la liste des connecteurs disponibles.</p>}
          colonnes={[
            { id: "n", titre: "Connecteur", entete: true, cellule: (c) => c.name },
            { id: "t", titre: "Type", cellule: (c) => libellesTypeIntegration[c.kind] ?? c.kind },
            { id: "e", titre: "État", cellule: (c) => <StatusBadge tone={tonStatut[c.status]}>{libellesStatutIntegration[c.status] ?? c.status}</StatusBadge> },
            { id: "a", titre: "Activé", cellule: (c) => (c.enabled ? "Oui" : "Non") },
            { id: "v", titre: "Dernière vérification", cellule: (c) => (c.lastCheckedAt ? formatInstant(c.lastCheckedAt) : "Jamais") },
            { id: "r", titre: "Dernière erreur", cellule: (c) => c.lastError ?? "Aucune" },
          ]}
        />
      </section>

      {existants.map((c) => {
        const modele = modeleDe(c);
        return (
          <Card key={c.id} title={c.name} headingLevel={2} actions={<StatusBadge tone={tonStatut[c.status]}>{libellesStatutIntegration[c.status] ?? c.status}</StatusBadge>}>
            {modele ? <p className="text-fg-muted">{modele.description}</p> : null}
            <FormAction action={enregistrerConnecteur} submitLabel="Enregistrer le connecteur">
              <input type="hidden" name="id" value={c.id} />
              <TextArea
                label="Paramètres non sensibles"
                name="config"
                rows={5}
                defaultValue={configVersTexte(c.config)}
                description={
                  modele
                    ? `Une ligne par paramètre, « clé = valeur ». Paramètres usuels : ${modele.champs.map((x) => x.libelle.toLowerCase()).join(" ; ")}.`
                    : "Une ligne par paramètre, « clé = valeur » (adresse, mode, correspondances). Aucun mot de passe ni jeton ici."
                }
              />
              <TextField
                label={modele?.secret ? `Référence du secret : ${modele.secret.toLowerCase()}` : "Référence du secret (facultative)"}
                name="secretRef"
                defaultValue={c.secretRef ?? ""}
                autoComplete="off"
                description="Nom de variable d’environnement en majuscules (CAS_CLIENT_SECRET) ou identifiant de coffre (vault:nexus/cas). Jamais le secret lui-même."
              />
              <Checkbox name="enabled" defaultSelected={c.enabled}>
                Connecteur activé
              </Checkbox>
              <p className="text-fg-muted">
                {c.lastCheckedAt ? `Dernière vérification : ${formatInstant(c.lastCheckedAt)}.` : "Jamais vérifié."} {c.lastError ? `Dernière erreur : ${c.lastError}.` : ""}
              </p>
            </FormAction>
            <div>
              <ActionConfirmee
                label="Supprimer le connecteur"
                ariaLabel={`Supprimer le connecteur ${c.name}`}
                title={`Supprimer le connecteur « ${c.name} » ?`}
                description="Sa configuration et sa référence de secret sont effacées. Le secret lui-même n’est pas touché."
                confirmLabel="Supprimer"
                action={supprimerConnecteur.bind(null, c.id)}
              />
            </div>
          </Card>
        );
      })}

      <section aria-labelledby="disponibles" className="flex flex-col gap-3">
        <h2 id="disponibles" className="text-lg font-semibold">
          Connecteurs disponibles
        </h2>
        <Tableau
          legende="Connecteurs prévus et non encore ajoutés"
          lignes={disponibles}
          vide={<p className="p-6 text-center text-fg-subtle">Tous les connecteurs prévus sont déjà ajoutés.</p>}
          colonnes={[
            { id: "n", titre: "Connecteur", entete: true, cellule: (m) => m.nom },
            { id: "f", titre: "Famille", cellule: (m) => m.famille },
            { id: "d", titre: "Direction", cellule: (m) => m.direction },
            { id: "p", titre: "Description", cellule: (m) => m.description },
            {
              id: "a",
              titre: "Action",
              cellule: (m) => (
                <ActionConfirmee
                  label="Ajouter"
                  ariaLabel={`Ajouter le connecteur ${m.nom}`}
                  title={`Ajouter le connecteur « ${m.nom} » ?`}
                  description="Il est créé inactif et vide : vous renseignez ensuite sa configuration."
                  confirmLabel="Ajouter"
                  destructive={false}
                  action={creerConnecteur.bind(null, m.id)}
                />
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}
