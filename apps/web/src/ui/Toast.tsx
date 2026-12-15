"use client";

import { X } from "lucide-react";
import {
  Button,
  Text,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from "react-aria-components";
import { StatusIcon, type Tone } from "./StatusBadge";

export interface ToastValue {
  title: string;
  description?: string;
  tone?: Tone;
}

export const toastQueue = new ToastQueue<ToastValue>({ maxVisibleToasts: 4 });

/** Affiche une notification éphémère (6 s, suspendue au survol et au focus). */
export function showToast(value: ToastValue, timeout = 6000) {
  return toastQueue.add(value, { timeout });
}

/** À monter une seule fois, dans le gabarit de l'application. */
export function AppToastRegion() {
  return (
    <ToastRegion
      queue={toastQueue}
      aria-label="Notifications"
      className="fixed inset-x-3 bottom-3 z-[70] flex flex-col gap-2 outline-none sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96"
    >
      {({ toast }) => (
        <Toast
          toast={toast}
          className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 text-fg shadow-pop outline-none data-[animation=entering]:animate-[ui-pop-in_160ms_ease-out]"
        >
          <StatusIcon tone={toast.content.tone ?? "info"} className="mt-0.5 size-5" />
          <ToastContent className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Text slot="title" className="font-medium">
              {toast.content.title}
            </Text>
            {toast.content.description ? (
              <Text slot="description" className="text-fg-muted">
                {toast.content.description}
              </Text>
            ) : null}
          </ToastContent>
          <Button
            slot="close"
            aria-label="Fermer la notification"
            className="-m-2 grid size-11 shrink-0 place-items-center rounded-md text-fg-muted data-[hovered]:bg-surface-hover md:size-9 md:-m-1.5"
          >
            <X aria-hidden className="size-4" />
          </Button>
        </Toast>
      )}
    </ToastRegion>
  );
}
