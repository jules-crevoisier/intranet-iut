"use client";

import { Bell } from "lucide-react";
import { Dialog, DialogTrigger, Heading, Popover } from "react-aria-components";
import { IconButton } from "@/ui/IconButton";

/**
 * Centre de notifications. Le module de notifications n'existe pas encore : le panneau l'indique
 * franchement plutôt que d'afficher des messages inventés.
 */
export function Notifications() {
  return (
    <DialogTrigger>
      <IconButton label="Notifications" icon={<Bell aria-hidden />} hideTooltip className="text-fg! md:size-10! [&_svg]:size-5!" />
      <Popover
        placement="bottom end"
        offset={8}
        className="z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-[10px] border border-border bg-surface data-[entering]:animate-[ui-pop-in_120ms_ease-out]"
      >
        <Dialog aria-label="Centre de notifications" className="flex flex-col gap-1 p-4 outline-none">
          <Heading slot="title" className="text-base font-semibold">
            Notifications
          </Heading>
          <p className="text-fg-muted">Aucune notification. Les décisions de réservation et les changements de séance apparaîtront ici.</p>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
