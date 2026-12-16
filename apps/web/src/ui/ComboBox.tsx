"use client";

import { ChevronDown } from "lucide-react";
import {
  Button,
  ComboBox as AriaComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  type ComboBoxProps as AriaComboBoxProps,
} from "react-aria-components";
import { cn } from "./cn";
import { FieldErrorText, FieldHelp, FieldLabel, fieldRoot, inputBox, optionClasses, popoverBox } from "./field";
import type { Option } from "./Select";

export interface ComboBoxProps extends Omit<AriaComboBoxProps<Option>, "children" | "items" | "defaultItems"> {
  label: string;
  options: Option[];
  placeholder?: string;
  description?: string;
  errorMessage?: string;
}

/** Liste déroulante avec saisie et filtrage. */
export function ComboBox({ label, options, placeholder, description, errorMessage, className, ...props }: ComboBoxProps) {
  return (
    <AriaComboBox
      {...props}
      defaultItems={options}
      className={(s) => cn(fieldRoot, typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <div className="relative">
        <Input placeholder={placeholder} className={cn(inputBox, "pr-11")} />
        <Button className="absolute inset-y-0 right-0 flex w-11 items-center justify-center cursor-pointer rounded-r-md text-fg-subtle data-[hovered]:text-fg">
          <ChevronDown aria-hidden className="size-4" />
        </Button>
      </div>
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
      <Popover className={popoverBox} offset={4}>
        <ListBox renderEmptyState={() => <p className="px-2.5 py-2 text-fg-subtle">Aucun résultat</p>} className="outline-none">
          {(o: Option) => (
            <ListBoxItem id={o.id} textValue={o.label} className={({ isFocused, isSelected }) => optionClasses(isFocused, isSelected)}>
              {o.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaComboBox>
  );
}
