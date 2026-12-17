"use client";

import { Suspense } from "react";
import { Link } from "@/ui/Link";
import { BrandMark } from "./Brand";
import { useIdentity } from "./Identity";

function Campus() {
  const identity = useIdentity();
  return <>{identity?.campus ?? "Intranet"}</>;
}

/** Identité de l'établissement dans le bandeau : marque, nom de l'IUT, mention « Intranet ». */
export function BandBrand() {
  return (
    <Link href="/" variant="quiet" className="flex min-h-11 min-w-0 items-center gap-3 rounded-[var(--radius-md)] pr-2 text-fg no-underline">
      <BrandMark />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-[0.9375rem] font-bold tracking-tight">
          <Suspense fallback="Intranet">
            <Campus />
          </Suspense>
        </span>
        <span className="truncate text-sm text-fg-muted">Intranet Nexus</span>
      </span>
    </Link>
  );
}
