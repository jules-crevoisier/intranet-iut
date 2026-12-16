"use client";

import type { ReactNode } from "react";
import { FieldError, Label, Text } from "react-aria-components";
import { cn } from "./cn";

/** Éléments communs aux champs de formulaire. */
export const fieldRoot = "nx-field flex flex-col gap-1.5 w-full";

export const inputBox =
  "w-full min-h-11 md:min-h-10 rounded-md border border-border-input bg-surface px-3 text-base text-fg placeholder:text-fg-subtle [&[type=date]]:min-w-[10.5rem] [&[type=date]]:pr-2 data-[disabled]:opacity-60 data-[invalid]:border-danger data-[invalid]:border-2 transition-colors";

export function FieldLabel({ children, isRequired }: { children: ReactNode; isRequired?: boolean }) {
  return (
    <Label className="text-sm font-medium text-fg">
      {children}
      {isRequired ? (
        <>
          <span aria-hidden className="font-bold text-danger-fg"> *</span>
          <span className="sr-only"> (obligatoire)</span>
        </>
      ) : null}
    </Label>
  );
}

export function FieldHelp({ description }: { description?: string }) {
  return description ? (
    <Text slot="description" className="text-sm text-fg-subtle">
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
  "z-50 min-w-[var(--trigger-width)] max-h-72 overflow-auto rounded-lg border border-border bg-surface p-1 data-[entering]:animate-[ui-pop-in_120ms_ease-out] outline-none";

export function optionClasses(isFocused: boolean, isSelected: boolean) {
  return cn(
    "flex items-center justify-between gap-3 rounded-md px-2.5 min-h-11 md:min-h-9 text-base outline-none cursor-default",
    isFocused ? "bg-surface-hover" : "",
    isSelected ? "font-medium" : "",
  );
}
