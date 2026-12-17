"use client";

import type { ReactNode } from "react";
import { FieldError, Label, Text } from "react-aria-components";
import { cn } from "./cn";

/** Éléments communs aux champs de formulaire. */
export const fieldRoot = "nx-field flex flex-col gap-1.5 w-full";

export const inputBox =
  "w-full min-h-11 md:min-h-[2.625rem] rounded-md border border-border-input bg-surface px-3.5 text-[0.875rem] text-fg placeholder:text-fg-subtle hover:border-[#707070] data-[hovered]:border-[#707070] focus:border-accent data-[focused]:border-accent data-[focus-within]:border-accent [&[type=date]]:min-w-[10.5rem] [&[type=date]]:pr-2 data-[disabled]:opacity-60 data-[invalid]:border-danger data-[invalid]:border-2 transition-colors";

export function FieldLabel({ children, isRequired }: { children: ReactNode; isRequired?: boolean }) {
  return (
    <Label className="text-[0.875rem] font-semibold text-fg">
      {isRequired ? <span aria-hidden className="mr-1 text-danger-fg">*</span> : null}
      {children}
      {isRequired ? <span className="sr-only"> (obligatoire)</span> : null}
    </Label>
  );
}

export function FieldHelp({ description }: { description?: string }) {
  return description ? (
    <Text slot="description" className="text-[0.8125rem] text-fg-muted">
      {description}
    </Text>
  ) : null;
}

export function FieldErrorText({ errorMessage }: { errorMessage?: string }) {
  return (
    <FieldError className="text-sm font-medium text-danger-fg">{errorMessage}</FieldError>
  );
}

export const popoverBox =
  "z-50 min-w-[var(--trigger-width)] max-h-72 overflow-auto rounded-md border border-border bg-surface p-1 data-[entering]:animate-[ui-pop-in_120ms_ease-out] outline-none";

export function optionClasses(isFocused: boolean, isSelected: boolean) {
  return cn(
    "flex items-center justify-between gap-3 rounded-sm px-2.5 min-h-11 md:min-h-9 text-[0.875rem] outline-none cursor-pointer",
    isFocused ? "bg-surface-hover" : "",
    isSelected ? "font-medium" : "",
  );
}
