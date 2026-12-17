"use client";

import { Button, LinkButton, Select, TextField } from "@/ui";

/** Filtres du catalogue : formulaire GET (l'adresse porte les filtres, partageable et accessible sans script). */
export function CatalogueFilters({
  categories,
  q,
  categoryId,
  day,
  action,
}: {
  categories: { id: string; label: string }[];
  q: string;
  categoryId: string;
  day: string;
  minDay?: string;
  action: string;
}) {
  const options = [{ id: "all", label: "Toutes les catégories" }, ...categories];
  return (
    <form method="get" action={action} role="search" aria-label="Filtrer le catalogue" className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="min-w-60 flex-1">
        <TextField label="Rechercher un matériel" name="q" defaultValue={q} placeholder="Nom, référence, caractéristique" />
      </div>
      <div className="w-56">
        <Select label="Catégorie" name="categorie" options={options} defaultSelectedKey={categoryId || "all"} />
      </div>
      <div className="w-52">
        <TextField label="Disponible le" name="jour" type="date" defaultValue={day} />
      </div>
      <div className="flex gap-2">
        <Button type="submit">Filtrer</Button>
        <LinkButton href={action} variant="ghost">
          Réinitialiser
        </LinkButton>
      </div>
    </form>
  );
}
