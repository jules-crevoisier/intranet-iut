"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, Select, TextArea, showToast } from "@/ui";
import type { ResultatAction } from "./actions";
import { emettreDocument, revoquerDocument } from "./actions-documents";

/** Demande de document : attestation en un clic, relevé après choix du semestre ; le secrétariat choisit l'étudiant. */
export function DemandeDocument({ semestres, etudiants }: { semestres: { id: string; label: string }[]; etudiants?: { id: string; label: string }[] }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [etudiant, setEtudiant] = useState<string | null>(null);
  const [semestre, setSemestre] = useState<string | null>(semestres[0]?.id ?? null);
  const lancer = (kind: string, periode: string | null) =>
    demarrer(async () => {
      const r = await emettreDocument(kind, periode, etudiant);
      showToast({ title: r.ok ? "Document établi" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
      if (r.ok && r.id) router.push(`/scolarite/documents/${r.id}`);
      else router.refresh();
    });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      {etudiants ? <Select label="Étudiant" options={etudiants} selectedKey={etudiant} onSelectionChange={(k) => setEtudiant(String(k))} placeholder="Choisir un étudiant" /> : null}
      <div>
        <Button isDisabled={enCours || (!!etudiants && !etudiant)} onPress={() => lancer("ATTESTATION_SCOLARITE", null)}>
          Établir une attestation de scolarité
        </Button>
      </div>
      <div className="flex flex-col gap-3">
        <Select label="Semestre du relevé de notes" options={semestres} selectedKey={semestre} onSelectionChange={(k) => setSemestre(String(k))} />
        <div>
          <Button variant="secondary" isDisabled={enCours || !semestre || (!!etudiants && !etudiant)} onPress={() => lancer("RELEVE_NOTES", semestre)}>
            Établir un relevé de notes
          </Button>
        </div>
      </div>
    </div>
  );
}

export function RevoquerDocument({ id, reference }: { id: string; reference: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <>
      <Button variant="danger" aria-label={`Révoquer le document ${reference}`} onPress={() => setOuvert(true)}>
        Révoquer
      </Button>
      <Dialog title={`Révoquer le document ${reference} ?`} description="Le document reste archivé mais n’est plus valable. L’étudiant le voit marqué comme révoqué, avec le motif." isOpen={ouvert} onOpenChange={setOuvert}>
        {({ close }) => (
          <div className="flex flex-col gap-4">
            <TextArea label="Motif de la révocation" value={motif} onChange={setMotif} rows={3} isRequired description="Entre 5 et 300 caractères." />
            {retour && !retour.ok ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger-fg">{retour.message}</p> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button
                variant="danger"
                isDisabled={enCours}
                onPress={() =>
                  demarrer(async () => {
                    const r = await revoquerDocument(id, motif);
                    setRetour(r);
                    if (r.ok) {
                      showToast({ title: "Fait", description: r.message, tone: "success" });
                      close();
                      router.refresh();
                    }
                  })
                }
              >
                Révoquer le document
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
