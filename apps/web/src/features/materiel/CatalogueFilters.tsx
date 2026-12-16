"use client";

import { parseDate } from "@internationalized/date";
import { Button, DatePicker, LinkButton, Select, TextField } from "@/ui";

/** Filtres du catalogue : formulaire GET (l'adresse porte les filtres, partageable et accessible sans script). */
export function CatalogueFilters({
  categories,
  q,
  categoryId,
  day,
  minDay,
  action,
}: {
  categories: { id: string; label: string }[];
  q: string;
  categoryId: string;
  day: string;
  minDay: string;
  action: string;
}) {
  const options = [{ id: "all", label: "Toutes les catégories" }, ...categories];
  return (
    <form method="get" action={action} role="search" aria-label="Filtrer le catalogue" className="grid items-end gap-4 rounded-lg border border-border bg-surface p-4 md:grid-cols-[1fr_14rem_12rem_auto]">
      <TextField label="Rechercher un matériel" name="q" defaultValue={q} placeholder="Nom, référence, caractéristique" />
      <Select label="Catégorie" name="categorie" options={options} defaultSelectedKey={categoryId || "all"} />
      <DatePicker label="Disponible le" name="jour" defaultValue={day ? parseDate(day) : undefined} minValue={parseDate(minDay)} />
      <div className="flex gap-2">
        <Button type="submit">Filtrer</Button>
        <LinkButton href={action} variant="ghost">
          Réinitialiser
        </LinkButton>
      </div>
    </form>
  );
}
