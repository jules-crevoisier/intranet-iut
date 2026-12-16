"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { modules } from "@/modules/registry";
import { IconChip } from "./IconChip";
import { moduleTheme } from "./moduleTheme";

function Chip() {
  const id = (usePathname() ?? "").split("/")[1];
  const mod = modules.find((m) => m.id === id);
  if (!mod) return null;
  return <IconChip icon={mod.icon} solid={moduleTheme(mod.id).solid} className="size-11 rounded-[12px] [&>svg]:size-6" />;
}

/** Pastille du module courant, devant le titre de page. */
export function RouteChip() {
  return (
    <Suspense fallback={null}>
      <Chip />
    </Suspense>
  );
}
