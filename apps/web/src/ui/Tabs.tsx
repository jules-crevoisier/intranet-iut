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
          "flex max-w-full gap-6 overflow-x-auto border-b border-border",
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
          "-mb-px flex min-h-11 cursor-default items-center gap-2 border-b-2 text-[0.9375rem] whitespace-nowrap transition-colors md:min-h-10",
          s.isSelected
            ? "border-fg font-semibold text-fg"
            : "border-transparent font-medium text-fg-muted data-[hovered]:text-fg",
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
