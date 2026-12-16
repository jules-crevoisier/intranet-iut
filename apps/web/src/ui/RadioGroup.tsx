"use client";

import {
  Radio as AriaRadio,
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
} from "react-aria-components";
import { cn } from "./cn";
import { FieldErrorText, FieldHelp, FieldLabel } from "./field";

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

export interface RadioGroupProps extends Omit<AriaRadioGroupProps, "children"> {
  label: string;
  options: RadioOption[];
  description?: string;
  errorMessage?: string;
}

export function RadioGroup({ label, options, description, errorMessage, className, ...props }: RadioGroupProps) {
  return (
    <AriaRadioGroup
      {...props}
      className={(s) => cn("flex flex-col gap-2", typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <FieldHelp description={description} />
      <div className="flex flex-col gap-3 pt-1">
        {options.map((o) => (
          <AriaRadio
            key={o.value}
            value={o.value}
            className="group flex items-start gap-3 min-h-6 cursor-pointer data-[disabled]:opacity-60"
          >
            {({ isSelected }) => (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border bg-surface group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-accent",
                    isSelected ? "border-accent" : "border-border-input group-data-[hovered]:border-fg",
                  )}
                >
                  {isSelected ? <span className="size-2.5 rounded-full bg-accent" /> : null}
                </span>
                <span className="flex flex-col">
                  <span className="text-[0.875rem] text-fg">{o.label}</span>
                  {o.description ? <span className="text-sm text-fg-subtle">{o.description}</span> : null}
                </span>
              </>
            )}
          </AriaRadio>
        ))}
      </div>
      <FieldErrorText errorMessage={errorMessage} />
    </AriaRadioGroup>
  );
}
