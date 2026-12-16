"use client";

import { ListFilter } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, LinkButton, Select, type Option } from "@/ui";
import { sessionKinds, kindShort } from "./labels";

const ALL = "__tous__";

export interface FilterValues {
  groupe?: string;
  enseignant?: string;
  salle?: string;
  type?: string;
}

export interface WeekFiltersProps {
  basePath: string;
  monday: string;
  view: string;
  values: FilterValues;
  groups?: Option[];
  teachers?: Option[];
  rooms?: Option[];
  /** Paramètres conservés tels quels (ex. tous=1). */
  keep?: Record<string, string>;
}

/** Filtres par groupe, enseignant, salle et type. Chaque changement met à jour l'adresse (partageable). */
export function WeekFilters({ basePath, monday, view, values, groups, teachers, rooms, keep = {} }: WeekFiltersProps) {
  const router = useRouter();
  const go = (name: keyof FilterValues, key: string) => {
    const q = new URLSearchParams({ semaine: monday, vue: view, ...keep });
    const next: FilterValues = { ...values, [name]: key === ALL ? undefined : key };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    router.push(`${basePath}?${q.toString()}`);
  };
  const withAll = (label: string, list: Option[]) => [{ id: ALL, label }, ...list];
  const actifs = Object.values(values).filter(Boolean).length;
  const [ouvert, setOuvert] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onPress={() => setOuvert(true)} className="gap-2">
        <ListFilter aria-hidden className="size-4" />
        Filtres{actifs ? ` (${actifs})` : ""}
      </Button>
      {actifs ? (
        <LinkButton variant="ghost" href={`${basePath}?${new URLSearchParams({ semaine: monday, vue: view, ...keep }).toString()}`}>
          Effacer les filtres
        </LinkButton>
      ) : null}
      <Dialog title="Filtrer l’emploi du temps" description="Chaque choix s’applique tout de suite." isOpen={ouvert} onOpenChange={setOuvert} size="sm">
        {({ close }) => (
          <form role="search" aria-label="Filtres de l’emploi du temps" className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
            {groups ? <Select label="Groupe" selectedKey={values.groupe ?? ALL} onSelectionChange={(k) => go("groupe", String(k))} options={withAll("Tous les groupes", groups)} /> : null}
            {teachers ? <Select label="Enseignant" selectedKey={values.enseignant ?? ALL} onSelectionChange={(k) => go("enseignant", String(k))} options={withAll("Tous les enseignants", teachers)} /> : null}
            {rooms ? <Select label="Salle" selectedKey={values.salle ?? ALL} onSelectionChange={(k) => go("salle", String(k))} options={withAll("Toutes les salles", rooms)} /> : null}
            <Select
              label="Type de séance"
              selectedKey={values.type ?? ALL}
              onSelectionChange={(k) => go("type", String(k))}
              options={withAll("Tous les types", sessionKinds.map((k) => ({ id: k, label: kindShort[k] ?? k })))}
            />
            <div className="flex justify-end">
              <Button onPress={close}>Terminé</Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
