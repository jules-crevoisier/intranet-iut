"use client";

import { useState } from "react";
import { Button, Dialog } from "@/ui";
import { FormulaireReservation } from "./FormulaireReservation";

interface Props {
  salleId: string;
  code: string;
  nom: string;
  capacite: number;
  date: string;
  debut: string;
  fin: string;
  effectif?: string;
  /** Créneau lisible, rappelé en tête de la fenêtre. */
  creneau: string;
}

/** Réserver depuis la liste des salles libres, sans quitter la page : le créneau cherché est déjà rempli. */
export function ReserverDirect({ salleId, code, nom, capacite, date, debut, fin, effectif, creneau }: Props) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)} aria-label={`Réserver la salle ${code}`}>
        Réserver
      </Button>
      <Dialog title={`Réserver ${code} – ${nom}`} description={`${creneau}. Vous pouvez encore ajuster le créneau.`} isOpen={ouvert} onOpenChange={setOuvert}>
        <FormulaireReservation salleId={salleId} capacite={capacite} date={date} debut={debut} fin={fin} effectif={effectif} />
      </Dialog>
    </>
  );
}
