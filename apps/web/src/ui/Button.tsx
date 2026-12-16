"use client";

import type { ReactNode } from "react";
import {
  Button as AriaButton,
  Link as AriaLink,
  type ButtonProps as AriaButtonProps,
  type LinkProps as AriaLinkProps,
} from "react-aria-components";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md px-5 min-h-11 md:min-h-[2.625rem] text-[0.875rem] font-semibold leading-none whitespace-nowrap select-none cursor-pointer transition-colors duration-100 data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-fg data-[hovered]:bg-accent-hover data-[pressed]:bg-[#00463e]",
  secondary:
    "bg-surface text-fg border border-[#a8a8a8] data-[hovered]:border-[#707070] data-[hovered]:bg-surface-hover data-[pressed]:bg-chip",
  ghost:
    "bg-transparent text-fg-muted data-[hovered]:bg-chip/70 data-[hovered]:text-fg data-[pressed]:bg-chip",
  danger:
    "bg-danger text-accent-fg data-[hovered]:bg-danger-hover data-[pressed]:bg-[#7a1209]",
};

export function buttonClasses(variant: ButtonVariant = "primary", className?: string) {
  return cn(base, variants[variant], className);
}

export interface ButtonProps extends AriaButtonProps {
  variant?: ButtonVariant;
}

/** Bouton d'action. Variantes : primary, secondary, ghost (discrète), danger. */
export function Button({ variant = "primary", className, ...props }: ButtonProps) {
  return (
    <AriaButton
      {...props}
      className={(state) =>
        buttonClasses(
          variant,
          typeof className === "function" ? className(state) : className,
        )
      }
    />
  );
}

export interface LinkButtonProps extends AriaLinkProps {
  variant?: ButtonVariant;
  children?: ReactNode;
}

/** Lien qui a l'apparence d'un bouton (navigation, pas action). */
export function LinkButton({ variant = "secondary", className, ...props }: LinkButtonProps) {
  return (
    <AriaLink
      {...props}
      className={(state) =>
        buttonClasses(
          variant,
          typeof className === "function" ? className(state) : className,
        )
      }
    />
  );
}
