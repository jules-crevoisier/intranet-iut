"use client";

import { FileText } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Button, ConfirmDialog, DataTable, Dialog, EmptyState, Link, Select, StatusBadge, TextField, type DataColumn } from "@/ui";
import { consulterPiece, instruireJustificatif, purgerPiecesEchues, supprimerPiece, type PieceConsultee, type ResultatAction } from "./actions";
import { FormMessage } from "./form-message";
import type { LigneDossier } from "./queries";

const MOTIFS_REFUS = [
  "Justificatif non recevable",
  "Dépôt hors délai",
  "Motif non reconnu",
  "Pièce illisible ou incomplète",
];

function EtatDossier({ d }: { d: LigneDossier }) {
  if (d.etat === "DECIDE") return <StatusBadge tone={d.decision === "ACCEPTEE" ? "success" : "danger"}>{d.decision === "ACCEPTEE" ? "Accepté" : "Refusé"}</StatusBadge>;
  if (d.etat === "COMPLEMENT") return <StatusBadge tone="warning">Pièce complémentaire demandée</StatusBadge>;
  return <StatusBadge tone="info">À traiter</StatusBadge>;
}

/** Visionneuse protégée : aucun téléchargement, l'ouverture est journalisée. */
function Visionneuse({ dossier }: { dossier: LigneDossier }) {
  const [ouvert, setOuvert] = useState(false);
  const [piece, setPiece] = useState<PieceConsultee | null>(null);
  const [, demarrer] = useTransition();

  function ouvrir() {
    setOuvert(true);
    setPiece(null);
    demarrer(async () => setPiece(await consulterPiece(dossier.id)));
  }
  return (
    <>
      <Button variant="secondary" onPress={ouvrir} isDisabled={!dossier.aPiece}>
        {dossier.aPiece ? "Ouvrir la pièce" : "Aucune pièce"}
      </Button>
      <Dialog title={`Pièce de ${dossier.etudiant}`} description="Aperçu protégé : pas de téléchargement. Cette ouverture est inscrite au journal d’audit." isOpen={ouvert} onOpenChange={setOuvert} size="md">
        {({ close }) => (
          <div className="flex flex-col gap-4">
            {!piece ? (
              <p role="status">Ouverture en cours…</p>
            ) : piece.ok && piece.piece ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="text-fg-muted">Fichier</dt>
                <dd>{piece.piece.nom}</dd>
                <dt className="text-fg-muted">Type et taille</dt>
                <dd>
                  {piece.piece.type}, {(piece.piece.taille / 1024).toFixed(0)} Ko
                </dd>
                <dt className="text-fg-muted">Motif déclaré</dt>
                <dd>{piece.motif}</dd>
                <dt className="text-fg-muted">Commentaire</dt>
                <dd>{piece.commentaire || "Aucun"}</dd>
                <dt className="text-fg-muted">Clé de stockage</dt>
                <dd className="break-all text-sm">{piece.piece.cle}</dd>
              </dl>
            ) : (
              <p role="alert" className="text-danger-fg">
                {piece.message}
              </p>
            )}
            <div className="flex justify-end">
              <Button variant="secondary" onPress={close}>
                Fermer
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

function Traitement({ dossier }: { dossier: LigneDossier }) {
  const [ouvert, setOuvert] = useState(false);
  const [decision, setDecision] = useState<string>("ACCEPTEE");
  const [motif, setMotif] = useState("");
  const [etat, action, enCours] = useActionState(instruireJustificatif, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  return (
    <>
      <Button onPress={() => setOuvert(true)} isDisabled={dossier.etat === "DECIDE"}>
        Traiter
      </Button>
      <Dialog title={`Dossier ${dossier.suivi}`} description={`${dossier.etudiant}, déposé le ${dossier.depot}.`} isOpen={ouvert} onOpenChange={setOuvert}>
        {({ close }) =>
          etat?.ok ? (
            <div className="flex flex-col gap-4">
              <FormMessage etat={etat} />
              <div className="flex justify-end">
                <Button onPress={close}>Fermer</Button>
              </div>
            </div>
          ) : (
            <form action={action} className="flex flex-col gap-4">
              <input type="hidden" name="dossierIds" value={dossier.id} />
              <input type="hidden" name="decision" value={decision} />
              <input type="hidden" name="motifGenerique" value={motif} />
              <Select
                label="Décision"
                options={[
                  { id: "ACCEPTEE", label: "Justifier l’absence" },
                  { id: "REFUSEE", label: "Refuser" },
                  { id: "COMPLEMENT", label: "Demander une pièce complémentaire" },
                ]}
                selectedKey={decision}
                onSelectionChange={(k) => setDecision(String(k))}
              />
              {decision === "REFUSEE" ? (
                <Select
                  label="Motif du refus"
                  description="Choisissez un motif général. N’écrivez aucune donnée de santé."
                  options={MOTIFS_REFUS.map((m) => ({ id: m, label: m }))}
                  selectedKey={motif || null}
                  onSelectionChange={(k) => setMotif(String(k))}
                  placeholder="Choisir un motif"
                  isInvalid={!!e.motifGenerique}
                  errorMessage={e.motifGenerique}
                />
              ) : null}
              {decision === "COMPLEMENT" ? (
                <TextField name="complement" label="Pièce attendue" description="300 caractères au plus." isInvalid={!!e.complement} errorMessage={e.complement} />
              ) : null}
              <FormMessage etat={etat} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours}>
                  Enregistrer la décision
                </Button>
              </div>
            </form>
          )
        }
      </Dialog>
    </>
  );
}

function SuppressionPiece({ dossier }: { dossier: LigneDossier }) {
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<ResultatAction | null>(null);
  const [, demarrer] = useTransition();
  return (
    <>
      <Button variant="ghost" onPress={() => setOuvert(true)} isDisabled={!dossier.aPiece}>
        Supprimer la pièce
      </Button>
      <ConfirmDialog
        title="Supprimer la pièce ?"
        description="La pièce et le motif déclaré seront effacés définitivement. La décision est conservée."
        confirmLabel="Supprimer la pièce"
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() => demarrer(async () => setMessage(await supprimerPiece(dossier.id)))}
      />
      {message ? <FormMessage etat={message} /> : null}
    </>
  );
}

export function FileJustificatifs({ dossiers }: { dossiers: LigneDossier[] }) {
  const [etatSerie, actionSerie, serieEnCours] = useActionState(instruireJustificatif, null as ResultatAction | null);
  const [purge, setPurge] = useState<ResultatAction | null>(null);
  const [, demarrer] = useTransition();
  const sansPiece = dossiers.filter((d) => d.etat === "EN_ATTENTE" && !d.aPiece);
  const enAttente = dossiers.filter((d) => d.etat !== "DECIDE");
  const decides = dossiers.filter((d) => d.etat === "DECIDE");

  const colonnes: DataColumn<LigneDossier>[] = [
    { id: "etudiant", header: "Étudiant", isRowHeader: true, sortValue: (d) => d.etudiant, cell: (d) => <span className="font-medium">{d.etudiant}</span> },
    { id: "depot", header: "Déposé le", sortValue: (d) => d.depotTri, cell: (d) => d.depot },
    { id: "motif", header: "Motif déclaré", cell: (d) => <>{d.motif}<span className="block text-sm text-fg-subtle">{d.categorie}</span></> },
    {
      id: "absences",
      header: "Absences concernées",
      cell: (d) => (
        <ul className="flex flex-col gap-0.5">
          {d.absences.map((a) => (
            <li key={a.id}>
              {a.seanceId ? <Link href={`/cours/seance/${a.seanceId}`}>{a.texte}<span className="sr-only"> : ouvrir la séance</span></Link> : a.texte}
            </li>
          ))}
        </ul>
      ),
    },
    { id: "etat", header: "État", cell: (d) => <div className="flex flex-col items-start gap-1"><EtatDossier d={d} />{d.tardif ? <StatusBadge tone="warning">Dépôt tardif</StatusBadge> : null}</div> },
    { id: "piece", header: "Pièce", cell: (d) => <Visionneuse dossier={d} /> },
    { id: "actions", header: "Décision", cell: (d) => <Traitement dossier={d} /> },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="titre-file" className="flex flex-col gap-3">
        <h2 id="titre-file" className="text-lg font-semibold">
          Justificatifs à traiter ({enAttente.length})
        </h2>
        <p className="text-fg-muted">Du plus ancien au plus récent. Les pièces s’ouvrent dans une visionneuse protégée ; chaque ouverture est journalisée.</p>
        <DataTable
          label="Justificatifs à traiter"
          columns={colonnes}
          rows={enAttente}
          defaultSort={{ column: "depot", direction: "ascending" }}
          emptyState={<EmptyState title="Aucun justificatif en attente" description="Les nouveaux dépôts apparaîtront ici, du plus ancien au plus récent." headingLevel={3} icon={FileText} />}
        />
      </section>

      {sansPiece.length > 1 ? (
        <section aria-labelledby="titre-serie" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <h2 id="titre-serie" className="text-lg font-semibold">
            Décision en série
          </h2>
          <p className="text-fg-muted">
            {sansPiece.length} justificatifs ne comportent aucune pièce (transport, entreprise…). Vous pouvez tous les justifier en une fois ; ceux avec pièce ne sont jamais traités en série.
          </p>
          <form action={actionSerie} className="flex flex-col gap-3">
            {sansPiece.map((d) => (
              <input key={d.id} type="hidden" name="dossierIds" value={d.id} />
            ))}
            <input type="hidden" name="decision" value="ACCEPTEE" />
            <FormMessage etat={etatSerie} />
            <div>
              <Button type="submit" isDisabled={serieEnCours}>
                Justifier les {sansPiece.length} justificatifs sans pièce
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      <section aria-labelledby="titre-decides" className="flex flex-col gap-3">
        <h2 id="titre-decides" className="text-lg font-semibold">
          Justificatifs décidés, pièce encore conservée ({decides.filter((d) => d.aPiece).length})
        </h2>
        <DataTable
          label="Justificatifs décidés"
          columns={[
            colonnes[0]!,
            colonnes[1]!,
            { id: "echeance", header: "Pièce supprimée automatiquement le", cell: (d) => d.echeance ?? "Non planifiée" },
            { id: "piece", header: "Pièce", cell: (d) => <Visionneuse dossier={d} /> },
            { id: "suppr", header: "Suppression", cell: (d) => <SuppressionPiece dossier={d} /> },
          ]}
          rows={decides.filter((d) => d.aPiece)}
          emptyState={<p className="p-6 text-center text-fg-subtle">Aucune pièce conservée après décision.</p>}
        />
        <div className="flex flex-col items-start gap-2">
          <Button variant="secondary" onPress={() => demarrer(async () => setPurge(await purgerPiecesEchues()))}>
            Supprimer les pièces échues
          </Button>
          {purge ? <FormMessage etat={purge} /> : null}
        </div>
      </section>
    </div>
  );
}
