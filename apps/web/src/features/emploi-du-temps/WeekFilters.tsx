"use client";

import { useRouter } from "next/navigation";
import { LinkButton, Select, type Option } from "@/ui";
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
  const any = Object.values(values).some(Boolean);

  return (
    <form role="search" aria-label="Filtres de l’emploi du temps" className="flex flex-wrap gap-3 xl:max-w-4xl [&>*]:min-w-52 [&>*]:flex-1" onSubmit={(e) => e.preventDefault()}>
      {groups ? <Select label="Groupe" selectedKey={values.groupe ?? ALL} onSelectionChange={(k) => go("groupe", String(k))} options={withAll("Tous les groupes", groups)} /> : null}
      {teachers ? <Select label="Enseignant" selectedKey={values.enseignant ?? ALL} onSelectionChange={(k) => go("enseignant", String(k))} options={withAll("Tous les enseignants", teachers)} /> : null}
      {rooms ? <Select label="Salle" selectedKey={values.salle ?? ALL} onSelectionChange={(k) => go("salle", String(k))} options={withAll("Toutes les salles", rooms)} /> : null}
      <Select
        label="Type de séance"
        selectedKey={values.type ?? ALL}
        onSelectionChange={(k) => go("type", String(k))}
        options={withAll("Tous les types", sessionKinds.map((k) => ({ id: k, label: kindShort[k] ?? k })))}
      />
      {any ? (
        <div className="flex items-end sm:col-span-2 lg:col-span-4">
          <LinkButton variant="ghost" href={`${basePath}?${new URLSearchParams({ semaine: monday, vue: view, ...keep }).toString()}`}>
            Effacer les filtres
          </LinkButton>
        </div>
      ) : null}
    </form>
  );
}
