"use client";

import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
} from "react-aria-components";
import { cn } from "./cn";

export function Tabs({ className, ...props }: TabsProps) {
  return (
    <AriaTabs
      {...props}
      className={(s) => cn("flex flex-col gap-4", typeof className === "function" ? className(s) : className)}
    />
  );
}

export function TabList<T extends object>({ className, ...props }: TabListProps<T>) {
  return (
    <AriaTabList
      {...props}
      className={(s) =>
        cn(
          "flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1",
          typeof className === "function" ? className(s) : className,
        )
      }
    />
  );
}

export function Tab({ className, ...props }: TabProps) {
  return (
    <AriaTab
      {...props}
      className={(s) =>
        cn(
          "flex min-h-10 cursor-default items-center rounded-md px-3.5 text-[0.9375rem] font-medium whitespace-nowrap transition-colors md:min-h-8",
          s.isSelected
            ? "bg-surface text-fg shadow-[0_0_0_1px_var(--border)]"
            : "text-fg-muted data-[hovered]:text-fg",
          typeof className === "function" ? className(s) : className,
        )
      }
    />
  );
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return (
    <AriaTabPanel
      {...props}
      className={(s) =>
        cn("rounded-md outline-none", typeof className === "function" ? className(s) : className)
      }
    />
  );
}
