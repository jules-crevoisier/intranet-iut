"use client";

import { Link as AriaLink, type LinkProps as AriaLinkProps } from "react-aria-components";
import { cn } from "./cn";

export interface LinkProps extends AriaLinkProps {
  /** inline : souligné, pour le texte courant. quiet : sobre, souligné au survol. */
  variant?: "inline" | "quiet";
}

export function Link({ variant = "inline", className, ...props }: LinkProps) {
  return (
    <AriaLink
      {...props}
      className={(state) =>
        cn(
          "rounded-sm cursor-pointer data-[disabled]:cursor-default data-[disabled]:opacity-60",
          variant === "inline"
            ? "text-accent underline underline-offset-[3px] decoration-1 data-[hovered]:decoration-2"
            : "text-fg data-[hovered]:underline underline-offset-[3px]",
          typeof className === "function" ? className(state) : className,
        )
      }
    />
  );
}
