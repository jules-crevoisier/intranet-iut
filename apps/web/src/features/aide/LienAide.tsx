"use client";

import { CircleHelp } from "lucide-react";
import { usePathname } from "next/navigation";
import { Link } from "@/ui/Link";

/** Bouton « ? » : ouvre le guide d'utilisation de la page affichée. */
export function LienAide({ className }: { className: string }) {
  const chemin = usePathname();
  return (
    <Link href={`/aide?depuis=${encodeURIComponent(chemin)}`} variant="quiet" aria-label="Aide : guide d’utilisation de cette page" className={className}>
      <CircleHelp aria-hidden />
    </Link>
  );
}
