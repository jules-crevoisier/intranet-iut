"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { IconButton } from "@/ui/IconButton";
import { Brand } from "./Brand";
import { SidebarNav } from "./SidebarNav";

/** Menu de navigation en tiroir pour les écrans étroits. */
export function MobileMenu() {
  const pathname = usePathname();
  // Le tiroir se referme tout seul quand la page change.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const isOpen = openAt === pathname;

  return (
    <div className="xl:hidden">
      <IconButton label="Ouvrir le menu" icon={<MenuIcon aria-hidden />} onPress={() => setOpenAt(pathname)} hideTooltip />
      <ModalOverlay
        isOpen={isOpen}
        onOpenChange={(o) => setOpenAt(o ? pathname : null)}
        isDismissable
        className="fixed inset-0 z-50 bg-overlay data-[entering]:animate-[ui-fade-in_150ms_ease-out]"
      >
        <Modal className="h-full w-[min(20rem,85vw)] bg-surface data-[entering]:animate-[ui-slide-in_180ms_ease-out]">
          <Dialog aria-label="Menu principal" className="flex h-full flex-col gap-6 p-3 outline-none">
            <div className="flex h-11 items-center justify-between pl-2">
              <Brand />
              <IconButton label="Fermer le menu" icon={<X aria-hidden />} onPress={() => setOpenAt(null)} hideTooltip />
            </div>
            <Heading slot="title" className="sr-only">
              Menu principal
            </Heading>
            <div className="flex-1 overflow-y-auto">
              <SidebarNav />
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </div>
  );
}
