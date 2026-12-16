/** Mise en colonnes des séances qui se chevauchent dans une journée (vue grille). */
export interface Placed<T> {
  item: T;
  lane: number;
  lanes: number;
}

export function layoutLanes<T extends { startMinute: number; endMinute: number }>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];

  const flush = () => {
    for (const p of cluster) p.lanes = laneEnds.length;
    out.push(...cluster);
    cluster = [];
    laneEnds = [];
    clusterEnd = -1;
  };

  for (const item of sorted) {
    if (cluster.length && item.startMinute >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= item.startMinute);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(item.endMinute);
    } else laneEnds[lane] = item.endMinute;
    clusterEnd = Math.max(clusterEnd, item.endMinute);
    cluster.push({ item, lane, lanes: 1 });
  }
  flush();
  return out;
}
