import { CLE_REGLES_SALLES, champsReglesSalles, minutesVersHeure, normaliserRegles } from "@/features/salles/regles";
import { inTenant, type ServerContext } from "@/server/context";
import { Card, Checkbox, TextArea, TextField } from "@/ui";
import { enregistrerParametre, restaurerParametre } from "../actions";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { champsRegles, creneauxVersTexte, vocabulaireVersTexte, type Creneau } from "../parametres";
import { formatInstant } from "./commun";

const nomsParametres: Record<string, string> = {
  timeSlots: "Grille de créneaux",
  vocabulary: "Vocabulaire",
  rules: "Règles de gestion",
  [CLE_REGLES_SALLES]: "Règles de réservation des salles",
};

/** Version en vigueur (contrôle de modification simultanée) et motif facultatif du changement. */
function ChampsVersion({ cle, version }: { cle: string; version: number | null }) {
  return (
    <>
      <input type="hidden" name="cle" value={cle} />
      {version !== null ? <input type="hidden" name="version" value={version} /> : null}
      <TextField label="Motif du changement (facultatif)" name="note" description="Conservé dans l’historique des versions, 200 caractères au plus." maxLength={200} />
    </>
  );
}

const valeurTexte = (v: unknown) => JSON.stringify(v);

export async function ContenuParametres(ctx: ServerContext) {
  const { parametres, surcharges, auteurs } = await inTenant(ctx, async (tx) => {
    const tous = await tx.organizationSetting.findMany({
      where: { organizationId: ctx.organizationId },
      include: { scope: { select: { name: true } }, revisions: { orderBy: { version: "desc" } } },
      orderBy: { key: "asc" },
    });
    const ids = [...new Set(tous.flatMap((p) => p.revisions.flatMap((r) => (r.authorId ? [r.authorId] : []))))];
    const users = ids.length ? await tx.user.findMany({ where: { organizationId: ctx.organizationId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true } }) : [];
    return {
      parametres: tous.filter((s) => s.scopeId === ctx.organizationId),
      surcharges: tous.filter((s) => s.scopeId !== ctx.organizationId).map((s) => ({ id: s.id, noeud: s.scope.name, cle: s.key, valeur: JSON.stringify(s.value) })),
      auteurs: new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`])),
    };
  });
  const parCle = new Map(parametres.map((p) => [p.key, p]));
  const reglesBrutes = parCle.get("rules");
  const creneaux = (Array.isArray(parCle.get("timeSlots")?.value) ? parCle.get("timeSlots")!.value : []) as unknown as Creneau[];
  const vocabulaire = (parCle.get("vocabulary")?.value ?? {}) as Record<string, string>;
  const regles = (reglesBrutes?.value ?? {}) as Record<string, number>;
  const reglesSalles = normaliserRegles(parCle.get(CLE_REGLES_SALLES)?.value);
  const versionDe = (cle: string) => parCle.get(cle)?.version ?? null;
  return (
    <div className="flex flex-col gap-6">
      <Card title="Grille de créneaux">
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer la grille">
          <ChampsVersion cle="timeSlots" version={versionDe("timeSlots")} />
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
          <ChampsVersion cle="vocabulary" version={versionDe("vocabulary")} />
          <TextArea
            label="Termes de l’établissement"
            name="valeur"
            rows={5}
            defaultValue={vocabulaireVersTexte(vocabulaire)}
            description="Une ligne par terme, au format « clé = terme affiché », par exemple « course = Ressource ». Les clés d’origine : department, group, course, period."
          />
        </FormAction>
      </Card>
      <Card title="Règles de gestion">
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer les règles">
          <ChampsVersion cle="rules" version={versionDe("rules")} />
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
      <Card title="Règles de réservation des salles">
        <p className="mb-3 max-w-3xl text-fg-muted">
          Appliquées à toute demande de réservation. Les règles de partage entre départements (mode de validation et priorité) se règlent salle par salle dans la section Salles.
        </p>
        <FormAction action={enregistrerParametre} submitLabel="Enregistrer les règles des salles">
          <ChampsVersion cle={CLE_REGLES_SALLES} version={versionDe(CLE_REGLES_SALLES)} />
          <div className="grid gap-4 sm:grid-cols-2">
            {champsReglesSalles
              .filter((c) => c.type !== "case")
              .map((c) => (
                <TextField
                  key={c.cle}
                  label={c.libelle}
                  name={c.cle}
                  type={c.type === "heure" ? "time" : "number"}
                  inputMode={c.type === "heure" ? undefined : "numeric"}
                  isRequired
                  defaultValue={c.type === "heure" ? minutesVersHeure(reglesSalles[c.cle] as number) : String(reglesSalles[c.cle])}
                  description={c.type === "heure" ? c.aide : `Entre ${c.min} et ${c.max}. ${c.aide}`.trim()}
                />
              ))}
          </div>
          <Checkbox name="amphiValidationManuelle" defaultSelected={reglesSalles.amphiValidationManuelle}>
            Validation manuelle des demandes sur amphithéâtre (sauf gestionnaire, direction, administrateur, responsable EDT et chef de département)
          </Checkbox>
        </FormAction>
      </Card>

      <section aria-labelledby="historique" className="flex flex-col gap-3">
        <h2 id="historique" className="text-lg font-semibold">
          Historique des versions
        </h2>
        <p className="max-w-3xl text-fg-muted">
          Chaque enregistrement crée une version. Rétablir une ancienne valeur crée une nouvelle version : rien n’est jamais effacé.
        </p>
        {parametres.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-6 text-center text-fg-subtle">Aucun paramètre enregistré pour l’établissement.</p>
        ) : (
          parametres.map((p) => (
            <details key={p.id} className="rounded-lg border border-border bg-surface">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 px-4 py-2 font-medium">
                {nomsParametres[p.key] ?? p.key}
                <span className="text-fg-muted">
                  {nomsParametres[p.key] ? `(${p.key}) ` : ""}version {p.version}, modifié le {formatInstant(p.updatedAt)}
                </span>
              </summary>
              <div className="px-4 pb-4">
                <Tableau
                  legende={`Versions du paramètre ${nomsParametres[p.key] ?? p.key}`}
                  lignes={p.revisions.map((r) => ({ ...r, id: r.id }))}
                  vide={<p className="p-6 text-center text-fg-subtle">Aucune version archivée : la valeur d’origine sera conservée au prochain changement.</p>}
                  colonnes={[
                    { id: "v", titre: "Version", entete: true, cellule: (r) => `Version ${r.version}${r.version === p.version ? " (en vigueur)" : ""}` },
                    { id: "d", titre: "Date", cellule: (r) => formatInstant(r.createdAt) },
                    { id: "a", titre: "Auteur", cellule: (r) => (r.authorId ? (auteurs.get(r.authorId) ?? "Compte archivé") : "Système") },
                    { id: "n", titre: "Motif", cellule: (r) => r.note ?? "Aucun" },
                    { id: "val", titre: "Valeur", cellule: (r) => <code className="text-sm break-words">{valeurTexte(r.value)}</code> },
                    {
                      id: "act",
                      titre: "Action",
                      cellule: (r) =>
                        r.version === p.version ? null : (
                          <ActionConfirmee
                            label="Rétablir"
                            ariaLabel={`Rétablir la version ${r.version} de ${nomsParametres[p.key] ?? p.key}`}
                            title={`Rétablir la version ${r.version} ?`}
                            description="Cette valeur redevient celle de l’établissement, sous un nouveau numéro de version."
                            confirmLabel="Rétablir"
                            destructive={false}
                            action={restaurerParametre.bind(null, p.id, r.version)}
                          />
                        ),
                    },
                  ]}
                />
              </div>
            </details>
          ))
        )}
      </section>

      <section aria-labelledby="surcharges" className="flex flex-col gap-3">
        <h2 id="surcharges" className="text-lg font-semibold">
          Paramètres propres à un sous-niveau
        </h2>
        <p className="max-w-3xl text-fg-muted">Lecture seule : ces surcharges priment sur les valeurs de l’établissement pour leur nœud.</p>
        <Tableau
          legende="Paramètres surchargés par une composante ou un département"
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
