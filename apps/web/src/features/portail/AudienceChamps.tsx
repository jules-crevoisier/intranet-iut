import { Checkbox } from "@/ui";
import { ROLES_DB } from "./validation";

/** Choix du public : aucune case cochée = tout le monde. */
export function AudienceChamps({ valeur = [] }: { valeur?: readonly string[] }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">Public concerné</legend>
      <p className="text-sm text-fg-muted">Sans case cochée, tout le monde le voit.</p>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {ROLES_DB.map((r) => (
          <Checkbox key={r.id} name="audience" value={r.id} defaultSelected={valeur.includes(r.id)}>
            {r.label}
          </Checkbox>
        ))}
      </div>
    </fieldset>
  );
}
