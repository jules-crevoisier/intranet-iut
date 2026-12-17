import Link from "next/link";
import { weekStart } from "./dates";

export type Vue = "jour" | "semaine" | "mois";

/**
 * Bascule Jour / Semaine / Mois, comme dans un agenda : on garde la date consultée en changeant de vue.
 * Liens simples (fonctionne sans JavaScript) ; la vue courante porte aria-current.
 */
export function VueSwitch({ current, ymd }: { current: Vue; ymd: string }) {
  const vues: { id: Vue; label: string; href: string }[] = [
    { id: "jour", label: "Jour", href: `/emploi-du-temps/jour?date=${ymd}` },
    { id: "semaine", label: "Semaine", href: `/emploi-du-temps?semaine=${weekStart(ymd)}` },
    { id: "mois", label: "Mois", href: `/emploi-du-temps/mois?mois=${ymd.slice(0, 7)}` },
  ];
  return (
    <nav aria-label="Vue du calendrier" className="flex items-center gap-0.5 rounded-[12px] bg-chip p-1">
      {vues.map((v) => (
        <Link
          key={v.id}
          href={v.href}
          aria-current={v.id === current ? "page" : undefined}
          className={`inline-flex min-h-9 items-center rounded-[8px] px-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-accent ${
            v.id === current ? "bg-surface font-semibold text-fg" : "font-medium text-fg-muted hover:text-fg"
          }`}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}
