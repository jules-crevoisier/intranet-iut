import { CalendarDays, History, Rss, Wand2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getContext } from "@/server/context";
import { canReadDrafts } from "./queries";

export type EdtPage = "calendrier" | "brouillons" | "journal" | "diffusion";

const base =
  "inline-flex min-h-9 items-center gap-2 rounded-[8px] px-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-accent [&_svg]:size-4";

async function Liens({ current }: { current: EdtPage }) {
  const ctx = await getContext();
  const items: { id: EdtPage; label: string; href: string; icon: typeof History }[] = [
    { id: "calendrier", label: "Calendrier", href: "/emploi-du-temps", icon: CalendarDays },
    ...(canReadDrafts(ctx) ? [{ id: "brouillons" as const, label: "Brouillons", href: "/emploi-du-temps/brouillons", icon: Wand2 }] : []),
    { id: "journal", label: "Journal", href: "/emploi-du-temps/journal", icon: History },
    { id: "diffusion", label: "S’abonner", href: "/emploi-du-temps/diffusion", icon: Rss },
  ];
  return (
    <nav aria-label="Pages de l’emploi du temps" className="flex flex-wrap items-center gap-0.5 rounded-[12px] bg-chip p-1">
      {items.map(({ id, label, href, icon: Icon }) => {
        const actif = id === current;
        return (
          <Link
            key={id}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={`${base} ${actif ? "bg-surface font-semibold text-fg" : "font-medium text-fg-muted hover:text-fg"}`}
          >
            <Icon aria-hidden /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pages de l'emploi du temps, à droite du titre : même barre sur le calendrier, le journal, l'abonnement et les brouillons. */
export function EdtActions({ current = "calendrier" }: { current?: EdtPage }) {
  return (
    <Suspense fallback={null}>
      <Liens current={current} />
    </Suspense>
  );
}
