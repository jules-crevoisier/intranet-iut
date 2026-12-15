"use client";

import {
  Input,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components";
import { cn } from "./cn";
import { FieldErrorText, FieldHelp, FieldLabel, fieldRoot, inputBox } from "./field";

export interface TextFieldProps extends Omit<AriaTextFieldProps, "children"> {
  label: string;
  description?: string;
  errorMessage?: string;
  placeholder?: string;
}

export function TextField({ label, description, errorMessage, placeholder, className, ...props }: TextFieldProps) {
  return (
    <AriaTextField
      {...props}
      className={(s) => cn(fieldRoot, typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <Input placeholder={placeholder} className={inputBox} />
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
    </AriaTextField>
  );
}

export function TextArea({ label, description, errorMessage, placeholder, rows = 4, className, ...props }: TextFieldProps & { rows?: number }) {
  return (
    <AriaTextField
      {...props}
      className={(s) => cn(fieldRoot, typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <AriaTextArea rows={rows} placeholder={placeholder} className={cn(inputBox, "py-2 resize-y leading-relaxed")} />
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
    </AriaTextField>
  );
}
