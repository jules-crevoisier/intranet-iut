import { redirect } from "next/navigation";

/** L'agenda des rendus est désormais la vue « Mois » de l'emploi du temps. */
export default async function Page({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { mois } = await searchParams;
  redirect(`/emploi-du-temps/mois${mois ? `?mois=${encodeURIComponent(mois)}` : ""}`);
}
