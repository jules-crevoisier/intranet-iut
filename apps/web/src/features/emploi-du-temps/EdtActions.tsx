import { History, Rss, Wand2 } from "lucide-react";
import { Suspense } from "react";
import { getContext } from "@/server/context";
import { LinkButton } from "@/ui";
import { canReadDrafts } from "./queries";

async function Liens() {
  const ctx = await getContext();
  return (
    <div className="flex flex-wrap items-center gap-1">
      {canReadDrafts(ctx) ? (
        <LinkButton variant="ghost" href="/emploi-du-temps/brouillons">
          <Wand2 aria-hidden /> Brouillons
        </LinkButton>
      ) : null}
      <LinkButton variant="ghost" href="/emploi-du-temps/journal">
        <History aria-hidden /> Journal
      </LinkButton>
      <LinkButton variant="ghost" href="/emploi-du-temps/diffusion">
        <Rss aria-hidden /> S’abonner
      </LinkButton>
    </div>
  );
}

/** Actions secondaires de l'emploi du temps, à droite du titre (au lieu d'une barre d'onglets entière). */
export function EdtActions() {
  return (
    <Suspense fallback={null}>
      <Liens />
    </Suspense>
  );
}
