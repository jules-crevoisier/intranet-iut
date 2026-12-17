"use client";

import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from "react-aria-components";
import { cn } from "./cn";

export interface SwitchProps extends Omit<AriaSwitchProps, "children"> {
  children: React.ReactNode;
  description?: string;
}

export function Switch({ children, description, className, ...props }: SwitchProps) {
  return (
    <AriaSwitch
      {...props}
      className={(s) =>
        cn(
          "group flex items-start gap-3 min-h-6 cursor-pointer data-[disabled]:opacity-60",
          typeof className === "function" ? className(s) : className,
        )
      }
    >
      {({ isSelected }) => (
        <>
          <span
            aria-hidden
            className={cn(
              "mt-px relative h-6 w-10 shrink-0 rounded-full border transition-colors group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-accent",
              isSelected ? "border-accent bg-accent" : "border-border-input bg-surface-muted",
            )}
          >
            <span
              className={cn(
                "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-all",
                isSelected ? "left-[1.375rem] bg-accent-fg" : "left-1 bg-fg-muted",
              )}
            />
          </span>
          <span className="flex flex-col">
            <span className="text-[0.875rem] text-fg">{children}</span>
            {description ? <span className="text-sm text-fg-subtle">{description}</span> : null}
          </span>
        </>
      )}
    </AriaSwitch>
  );
}
