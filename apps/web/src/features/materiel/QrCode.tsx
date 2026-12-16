import { headers } from "next/headers";
import QRCode from "qrcode";

/** QR code (SVG, contraste fort) d'un lien interne : au comptoir, le gestionnaire le scanne pour ouvrir l'emprunt. */
export async function QrCode({ chemin, titre }: { chemin: string; titre: string }) {
  const h = await headers();
  const hote = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = (h.get("x-forwarded-proto") ?? (hote.startsWith("localhost") ? "http" : "https")).split(",")[0]!.trim();
  const svg = await QRCode.toString(`${proto}://${hote}${chemin}`, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  const accessible = svg.replace("<svg ", `<svg role="img" aria-label="${titre.replace(/"/g, "")}" class="size-32" `);
  return <div className="inline-block rounded-md border border-border bg-white p-1" dangerouslySetInnerHTML={{ __html: accessible }} />;
}
