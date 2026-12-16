"use client";

import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  DateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  Popover,
  type DateValue,
  type DatePickerProps as AriaDatePickerProps,
} from "react-aria-components";
import { Suspense } from "react";
import { cn } from "./cn";
import { Skeleton } from "./Skeleton";
import { FieldErrorText, FieldHelp, FieldLabel, fieldRoot, inputBox } from "./field";

export interface DatePickerProps<T extends DateValue = DateValue>
  extends Omit<AriaDatePickerProps<T>, "children"> {
  label: string;
  description?: string;
  errorMessage?: string;
}

function DatePickerInner<T extends DateValue>({ label, description, errorMessage, className, ...props }: DatePickerProps<T>) {
  return (
    <AriaDatePicker
      {...props}
      className={(s) => cn(fieldRoot, typeof className === "function" ? className(s) : className)}
    >
      <FieldLabel isRequired={props.isRequired}>{label}</FieldLabel>
      <Group className={cn(inputBox, "flex items-center gap-1 pr-1 data-[focus-within]:outline-2 data-[focus-within]:outline-offset-2 data-[focus-within]:outline-accent")}>
        <DateInput className="flex flex-1 items-center py-1.5">
          {(segment) => (
            <DateSegment
              segment={segment}
              className="inline-block min-h-6 min-w-6 rounded-sm px-1 text-center leading-6 tabular-nums caret-transparent outline-none data-[placeholder]:text-fg-subtle data-[focused]:bg-accent data-[focused]:text-accent-fg data-[type=literal]:min-w-0 data-[type=literal]:px-0"
            />
          )}
        </DateInput>
        <Button className="grid size-9 place-items-center rounded-md text-fg-muted data-[hovered]:bg-surface-hover data-[hovered]:text-fg">
          <CalendarIcon aria-hidden className="size-4" />
        </Button>
      </Group>
      <FieldHelp description={description} />
      <FieldErrorText errorMessage={errorMessage} />
      <Popover offset={4} className="z-50 rounded-lg border border-border bg-surface p-3 shadow-pop data-[entering]:animate-[ui-pop-in_120ms_ease-out]">
        <Dialog className="outline-none">
          <Calendar className="w-fit">
            <header className="mb-2 flex items-center justify-between gap-2">
              <Button slot="previous" className="grid size-11 md:size-9 place-items-center rounded-md text-fg-muted data-[hovered]:bg-surface-hover">
                <ChevronLeft aria-hidden className="size-4" />
              </Button>
              <Heading className="text-base font-medium capitalize" />
              <Button slot="next" className="grid size-11 md:size-9 place-items-center rounded-md text-fg-muted data-[hovered]:bg-surface-hover">
                <ChevronRight aria-hidden className="size-4" />
              </Button>
            </header>
            <CalendarGrid className="border-separate border-spacing-0.5">
              <CalendarGridHeader>
                {(day) => <CalendarHeaderCell className="pb-1 text-sm font-medium text-fg-subtle">{day}</CalendarHeaderCell>}
              </CalendarGridHeader>
              <CalendarGridBody>
              {(date) => (
                <CalendarCell
                  date={date}
                  className="grid size-11 md:size-9 cursor-default place-items-center rounded-md text-base tabular-nums outline-none data-[hovered]:bg-surface-hover data-[selected]:bg-accent data-[selected]:text-accent-fg data-[outside-month]:hidden data-[unavailable]:text-fg-subtle data-[unavailable]:line-through data-[disabled]:text-fg-subtle data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-1 data-[focus-visible]:outline-accent"
                />
              )}
              </CalendarGridBody>
            </CalendarGrid>
          </Calendar>
        </Dialog>
      </Popover>
    </AriaDatePicker>
  );
}

/**
 * Le calendrier lit la date du jour : avec les Cache Components de Next.js,
 * il doit être rendu en flux (Suspense) plutôt que pré-rendu.
 */
export function DatePicker<T extends DateValue>(props: DatePickerProps<T>) {
  return (
    <Suspense
      fallback={
        <div role="status" className={cn(fieldRoot, "gap-1.5")}>
          <span className="text-sm font-medium">{props.label}</span>
          <Skeleton className="h-11 w-full md:h-10" />
          <span className="sr-only">Chargement du champ de date</span>
        </div>
      }
    >
      <DatePickerInner {...props} />
    </Suspense>
  );
}
