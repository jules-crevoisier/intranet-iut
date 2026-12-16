"use client";

import type { ReactNode } from "react";
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import { cn } from "./cn";
import { Tooltip } from "./Tooltip";

export interface IconButtonProps extends Omit<AriaButtonProps, "children" | "aria-label"> {
  /** Libellé accessible obligatoire (affiché aussi dans l'infobulle). */
  label: string;
  icon: ReactNode;
  variant?: "ghost" | "secondary";
  /** Désactive l'infobulle quand le libellé est déjà visible ailleurs. */
  hideTooltip?: boolean;
}

export function IconButton({
  label,
  icon,
  variant = "ghost",
  hideTooltip,
  className,
  ...props
}: IconButtonProps) {
  const button = (
    <AriaButton
      {...props}
      aria-label={label}
      className={(state) =>
        cn(
          "inline-flex items-center justify-center rounded-md size-11 md:size-9 shrink-0 cursor-pointer transition-colors duration-100 data-[disabled]:opacity-50 [&_svg]:size-[1.125rem]",
          variant === "ghost"
            ? "text-fg-muted data-[hovered]:bg-chip/70 data-[hovered]:text-fg data-[pressed]:bg-chip"
            : "border border-[#a8a8a8] bg-surface text-fg data-[hovered]:border-[#707070] data-[hovered]:bg-surface-hover data-[pressed]:bg-chip",
          typeof className === "function" ? className(state) : className,
        )
      }
    >
      {icon}
    </AriaButton>
  );
  return hideTooltip ? button : <Tooltip content={label}>{button}</Tooltip>;
}
