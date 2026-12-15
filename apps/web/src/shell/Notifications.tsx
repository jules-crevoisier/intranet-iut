"use client";

import { Bell } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogTrigger, Heading, Popover } from "react-aria-components";
import { notifications } from "@/mocks/data";
import { Button } from "@/ui/Button";
import { IconButton } from "@/ui/IconButton";

export function Notifications() {
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const unread = notifications.filter((n) => n.unread && !readIds.has(n.id));

  return (
    <DialogTrigger>
      <span className="relative">
        <IconButton
          label={unread.length > 0 ? `Notifications, ${unread.length} non lues` : "Notifications"}
          icon={<Bell aria-hidden />}
          hideTooltip
        />
        {unread.length > 0 ? (
          <span
            aria-hidden
            className="pointer-events-none absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold leading-5 text-accent-fg"
          >
            {unread.length}
          </span>
        ) : null}
      </span>
      <Popover
        placement="bottom end"
        offset={8}
        className="z-50 w-[min(24rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-surface shadow-pop data-[entering]:animate-[ui-pop-in_120ms_ease-out]"
      >
        <Dialog aria-label="Centre de notifications" className="flex flex-col outline-none">
          <div className="flex items-center justify-between gap-3 px-4 pt-3">
            <Heading slot="title" className="text-base font-semibold">
              Notifications
            </Heading>
            <Button variant="ghost" isDisabled={unread.length === 0} onPress={() => setReadIds(new Set(notifications.map((n) => n.id)))}>
              Tout marquer comme lu
            </Button>
          </div>
          <ul className="flex max-h-[60dvh] flex-col gap-1 overflow-y-auto p-2">
            {notifications.map((n) => {
              const isUnread = n.unread && !readIds.has(n.id);
              return (
                <li key={n.id} className="flex flex-col gap-0.5 rounded-md px-2.5 py-2">
                  <p className={isUnread ? "font-semibold" : "font-medium"}>
                    {isUnread ? <span className="mr-2 rounded-sm bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent-soft-fg">Nouveau</span> : null}
                    {n.title}
                  </p>
                  <p className="text-sm text-fg-muted">{n.detail}</p>
                  <p className="text-sm text-fg-subtle">{n.when}</p>
                </li>
              );
            })}
          </ul>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
