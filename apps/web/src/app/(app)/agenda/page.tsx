import { redirect } from "next/navigation";

/** L'agenda des rendus est une vue de l'emploi du temps. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const mois = typeof sp.mois === "string" && /^\d{4}-\d{2}$/.test(sp.mois) ? `?mois=${sp.mois}` : "";
  redirect(`/emploi-du-temps/agenda${mois}`);
}
