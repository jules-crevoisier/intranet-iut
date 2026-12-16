"use client";

import { Check, ChevronDown } from "lucide-react";
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  type SelectProps as AriaSelectProps,
} from "react-aria-components";
import { cn } from "./cn";
import { FieldErrorText, FieldHelp, FieldLabel, fieldRoot, inputBox, optionClasses, popoverBox } from "./field";

export interface Option {
  id: string;
  label: string;
}

export interface SelectProps<T extends object = Option>
  extends Omit<AriaSelectProps<T>, "children" | "items"> {
  label: string;
  options: Option[];
  description?: string;
  errorMessage?: string;
}

export function Select({ label, options, description, errorMessage, className, ...props }: SelectProps) {
  return (
    <AriaSelect
      {...props}
      className={(s) => cn(fieldRoot, typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <Button className={cn(inputBox, "flex items-center justify-between gap-2 text-left cursor-pointer data-[pressed]:border-accent data-[pressed]:bg-surface")}>
        <SelectValue className="truncate data-[placeholder]:text-fg-subtle" />
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-subtle" />
      </Button>
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
      <Popover className={popoverBox} offset={4}>
        <ListBox items={options} className="outline-none">
          {(o) => (
            <ListBoxItem id={o.id} textValue={o.label} className={({ isFocused, isSelected }) => optionClasses(isFocused, isSelected)}>
              {({ isSelected }) => (
                <>
                  <span className="truncate">{o.label}</span>
                  {isSelected ? <Check aria-hidden className="size-4 shrink-0 text-accent" /> : null}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
