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
          "flex max-w-full flex-wrap gap-2 overflow-x-auto",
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
          "flex min-h-11 cursor-pointer items-center gap-2 rounded-sm px-4 text-[0.875rem] font-medium whitespace-nowrap transition-colors md:min-h-[2.125rem]",
          s.isSelected
            ? "bg-tab-dark text-white"
            : "text-fg data-[hovered]:bg-chip/70 data-[pressed]:bg-chip",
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
