"use client";

import type { ReactNode } from "react";
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";
import { Button } from "./Button";
import { cn } from "./cn";

export { DialogTrigger };

export interface DialogProps {
  title: string;
  description?: string;
  /** Contenu, ou fonction recevant `close`. */
  children?: ReactNode | ((opts: { close: () => void }) => ReactNode);
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  /** Fermeture au clic extérieur (désactivé pour les confirmations). */
  isDismissable?: boolean;
  role?: "dialog" | "alertdialog";
  size?: "sm" | "md" | "lg";
}

const sizes = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" };

/** Boîte de dialogue modale. S'utilise seule (isOpen) ou dans un DialogTrigger. */
export function Dialog({
  title,
  description,
  children,
  isOpen,
  onOpenChange,
  isDismissable = true,
  role = "dialog",
  size = "md",
}: DialogProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      className="fixed inset-0 z-50 flex items-end justify-center bg-overlay p-0 sm:items-center sm:p-4 data-[entering]:animate-[ui-fade-in_150ms_ease-out]"
    >
      <Modal
        className={cn(
          "w-full max-h-[90dvh] overflow-auto rounded-t-lg bg-surface text-fg sm:rounded-lg data-[entering]:animate-[ui-pop-in_160ms_ease-out]",
          sizes[size],
        )}
      >
        <AriaDialog role={role} className="nx-dialog flex flex-col gap-5 p-6 outline-none">
          {({ close }) => (
            <>
              <div className="-mx-6 -mt-6 flex flex-col gap-1.5 border-b border-border px-6 pb-5 pt-6">
                <Heading slot="title" className="text-[1.375rem] font-medium leading-snug">
                  {title}
                </Heading>
                {description ? <p className="text-fg-muted">{description}</p> : null}
              </div>
              {typeof children === "function" ? children({ close }) : children}
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}

export interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Action destructrice : bouton rouge, focus initial sur « Annuler ». */
  destructive?: boolean;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  onConfirm: () => void;
}

/** Confirmation obligatoire avant toute action destructrice. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "Annuler",
  destructive = true,
  isOpen,
  onOpenChange,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog
      title={title}
      description={description}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={false}
      role={destructive ? "alertdialog" : "dialog"}
      size="sm"
    >
      {({ close }) => (
        <div className="-mx-6 -mb-1 mt-1 flex flex-col-reverse gap-3 border-t border-border px-6 pt-5 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="secondary" autoFocus onPress={close}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            onPress={() => {
              onConfirm();
              close();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
