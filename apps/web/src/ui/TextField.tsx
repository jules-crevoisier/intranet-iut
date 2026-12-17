"use client";

import {
  Input,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { cn } from "./cn";
import { DatePicker } from "./DatePicker";
import { FieldErrorText, FieldHelp, FieldLabel, fieldRoot, inputBox } from "./field";

export interface TextFieldProps extends Omit<AriaTextFieldProps, "children"> {
  label: string;
  description?: string;
  errorMessage?: string;
  placeholder?: string;
}

function versDate(v: string | undefined | null): CalendarDate | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  try {
    return parseDate(v);
  } catch {
    return null;
  }
}

/**
 * Champ de date : le sélecteur maison (saisie jour / mois / année en français et calendrier) remplace le champ du navigateur,
 * dont l'aspect et l'ordre jour/mois varient d'un navigateur à l'autre. Même interface qu'un champ texte : valeur « AAAA-MM-JJ ».
 */
function ChampDate({ label, description, errorMessage, className, value, defaultValue, onChange, name, isRequired, isDisabled, isInvalid, isReadOnly, autoFocus }: TextFieldProps) {
  const controle = value !== undefined;
  return (
    <DatePicker
      label={label}
      description={description}
      errorMessage={errorMessage}
      name={name}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      isReadOnly={isReadOnly}
      autoFocus={autoFocus}
      granularity="day"
      className={typeof className === "string" ? className : undefined}
      {...(controle ? { value: versDate(value) } : { defaultValue: versDate(defaultValue) })}
      onChange={(d) => onChange?.(d ? d.toString() : "")}
    />
  );
}

export function TextField({ label, description, errorMessage, placeholder, className, ...props }: TextFieldProps) {
  if (props.type === "date") return <ChampDate label={label} description={description} errorMessage={errorMessage} className={className} {...props} />;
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
