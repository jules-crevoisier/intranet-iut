import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuLiens } from "@/features/portail/sections-liens";

export const metadata: Metadata = { title: "Liens rapides" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PageAdmin section="liens" titre="Liens rapides" description="Choisissez et ordonnez les accès rapides vers les outils internes et externes." contenu={ContenuLiens} searchParams={searchParams} />;
}
