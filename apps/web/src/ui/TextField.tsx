"use client";

import {
  DateInput,
  DateSegment,
  Input,
  TimeField as AriaTimeField,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components";
import { parseDate, parseTime, type CalendarDate, type Time } from "@internationalized/date";
import { useState } from "react";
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

function versHeure(v: string | undefined | null): Time | null {
  if (!v || !/^\d{2}:\d{2}/.test(v)) return null;
  try {
    return parseTime(v.slice(0, 5));
  } catch {
    return null;
  }
}

/**
 * Champ d'heure : saisie heures / minutes sur 24 h, en français, quel que soit le navigateur
 * (le champ natif affiche « 02:00 PM » sur un système réglé en anglais). Valeur « HH:MM ».
 */
function ChampHeure({ label, description, errorMessage, className, value, defaultValue, onChange, name, isRequired, isDisabled, isInvalid, isReadOnly, autoFocus }: TextFieldProps) {
  const controle = value !== undefined;
  const [interne, setInterne] = useState(defaultValue ?? "");
  const courant = controle ? (value ?? "") : interne;
  return (
    <AriaTimeField
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      isReadOnly={isReadOnly}
      autoFocus={autoFocus}
      hourCycle={24}
      granularity="minute"
      shouldForceLeadingZeros
      {...(controle ? { value: versHeure(value) } : { defaultValue: versHeure(defaultValue) })}
      onChange={(t) => {
        const v = t ? `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}` : "";
        if (!controle) setInterne(v);
        onChange?.(v);
      }}
      className={cn(fieldRoot, typeof className === "string" ? className : undefined)}
    >
      {/* Valeur envoyée au serveur au format « HH:MM » (le champ d'origine envoie « HH:MM:SS »). */}
      {name ? <input type="hidden" name={name} value={courant} /> : null}
      <FieldLabel isRequired={isRequired}>{label}</FieldLabel>
      <DateInput className={cn(inputBox, "flex items-center py-1.5 data-[focus-within]:outline-2 data-[focus-within]:outline-offset-2 data-[focus-within]:outline-accent")}>
        {(segment) => (
          <DateSegment
            segment={segment}
            className="inline-block min-h-6 min-w-6 rounded-sm px-1 text-center leading-6 tabular-nums caret-transparent outline-none data-[placeholder]:text-fg-subtle data-[focused]:bg-accent data-[focused]:text-accent-fg data-[type=literal]:min-w-0 data-[type=literal]:px-0"
          />
        )}
      </DateInput>
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
    </AriaTimeField>
  );
}

export function TextField({ label, description, errorMessage, placeholder, className, ...props }: TextFieldProps) {
  if (props.type === "date") return <ChampDate label={label} description={description} errorMessage={errorMessage} className={className} {...props} />;
  if (props.type === "time") return <ChampHeure label={label} description={description} errorMessage={errorMessage} className={className} {...props} />;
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
