"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { I18nProvider, RouterProvider } from "react-aria-components";
import { AppToastRegion } from "@/ui/Toast";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: NonNullable<Parameters<ReturnType<typeof useRouter>["push"]>[1]>;
  }
}

/** Langue française, navigation côté client pour les liens React Aria, toasts. */
export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <I18nProvider locale="fr-FR">
      <RouterProvider navigate={(to, options) => router.push(to, options)}>
        {children}
        <AppToastRegion />
      </RouterProvider>
    </I18nProvider>
  );
}
