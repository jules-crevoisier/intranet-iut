"use client";

import type { ReactNode } from "react";
import { Tooltip as AriaTooltip, TooltipTrigger } from "react-aria-components";

export interface TooltipProps {
  content: ReactNode;
  /** Un élément focusable (Button, IconButton, Link). */
  children: ReactNode;
  placement?: "top" | "bottom" | "left" | "right";
  delay?: number;
}

/** Infobulle complémentaire : ne jamais y mettre une information indispensable. */
export function Tooltip({ content, children, placement = "bottom", delay = 500 }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={100}>
      {children}
      <AriaTooltip
        placement={placement}
        offset={6}
        className="z-[60] max-w-64 rounded-md bg-fg px-2.5 py-1.5 text-sm font-medium leading-snug text-bg shadow-pop data-[entering]:animate-[ui-fade-in_120ms_ease-out]"
      >
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
