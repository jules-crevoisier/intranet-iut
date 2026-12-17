"use client";

import { Check, Minus } from "lucide-react";
import { Checkbox as AriaCheckbox, type CheckboxProps as AriaCheckboxProps } from "react-aria-components";
import { cn } from "./cn";

export interface CheckboxProps extends Omit<AriaCheckboxProps, "children"> {
  children?: React.ReactNode;
  description?: string;
}

export function Checkbox({ children, description, className, ...props }: CheckboxProps) {
  return (
    <AriaCheckbox
      {...props}
      className={(s) =>
        cn(
          "group flex items-start gap-3 min-h-6 cursor-pointer data-[disabled]:opacity-60",
          typeof className === "function" ? className(s) : className,
        )
      }
    >
      {({ isSelected, isIndeterminate }) => (
        <>
          <span
            aria-hidden
            className={cn(
              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-sm border transition-colors group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-accent",
              isSelected || isIndeterminate
                ? "border-accent bg-accent text-accent-fg"
                : "border-border-input bg-surface group-data-[hovered]:border-fg",
            )}
          >
            {isIndeterminate ? <Minus className="size-3.5" strokeWidth={3} /> : isSelected ? <Check className="size-3.5" strokeWidth={3} /> : null}
          </span>
          {children ? (
            <span className="flex flex-col">
              <span className="text-[0.875rem] text-fg">{children}</span>
              {description ? <span className="text-sm text-fg-subtle">{description}</span> : null}
            </span>
          ) : null}
        </>
      )}
    </AriaCheckbox>
  );
}
