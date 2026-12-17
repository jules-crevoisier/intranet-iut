/** Lieu de retrait réel : salle de l'établissement (pickupRoom) et/ou précision libre (pickupLocation). */

export const ROOM_SELECT = { select: { id: true, name: true, building: true } } as const;

export interface Place {
  roomId: string | null;
  /** Nom de la salle, avec son bâtiment. */
  roomLabel: string | null;
  /** Précision libre (pickupLocation). */
  location: string | null;
  /** Texte complet : salle, bâtiment et précision. */
  label: string;
  /** Vrai si le lieu est renseigné en base. */
  known: boolean;
}

export const UNKNOWN_PLACE = "Lieu de retrait à confirmer auprès du gestionnaire";

export function placeOf(src: {
  pickupRoom?: { id: string; name: string; building: string | null } | null;
  pickupLocation?: string | null;
}): Place {
  const room = src.pickupRoom ?? null;
  const parts = [room ? (room.building ? `${room.name} (${room.building})` : room.name) : null, src.pickupLocation?.trim() || null].filter(
    (p): p is string => !!p,
  );
  if (parts.length === 0) return { roomId: null, roomLabel: null, location: null, label: UNKNOWN_PLACE, known: false };
  return { roomId: room?.id ?? null, roomLabel: room ? (room.building ? `${room.name} (${room.building})` : room.name) : null, location: src.pickupLocation?.trim() || null, label: parts.join(", "), known: true };
}
