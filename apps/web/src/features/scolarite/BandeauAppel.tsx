import { ClipboardCheck } from "lucide-react";
import { Suspense } from "react";
import { getContext, inTenant } from "@/server/context";
import { getModule } from "@/modules/registry";
import { LinkButton } from "@/ui";
import { peutFaireAppel } from "./permissions";
import { appelAFaire } from "./queries";

async function Contenu() {
  const ctx = await getContext();
  if (!peutFaireAppel(ctx.dbRole) || ctx.dbRole === "SECRETARIAT" || !getModule("scolarite").roles.includes(ctx.role)) return null;
  const s = await inTenant(ctx, (tx) => appelAFaire(tx, ctx));
  if (!s) return null;
  return (
    <section aria-label="Appel à faire" className="flex flex-col gap-3 rounded-lg border border-accent bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-accent-soft-fg">{s.enCours ? "Séance en cours" : "Prochaine séance"} · {s.quand}</p>
        <p className="break-words text-lg font-semibold">{s.titre}</p>
        <p className="text-fg-muted">{s.groupes}</p>
      </div>
      <LinkButton href={`/scolarite/appel/${s.id}`} variant="primary" className="min-h-12 shrink-0 gap-2 px-6 text-base">
        <ClipboardCheck aria-hidden className="size-5" />
        Faire l’appel
        <span className="sr-only"> : {s.titre}</span>
      </LinkButton>
    </section>
  );
}

/** Bouton d'appel bien visible sur la séance en cours ou la prochaine : en haut de l'accueil et de l'emploi du temps de l'enseignant. */
export function BandeauAppel() {
  return (
    <Suspense fallback={null}>
      <Contenu />
    </Suspense>
  );
}
