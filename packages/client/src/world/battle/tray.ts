/** Where the dice of a fight roll. All lengths in units of the ground, `z` as the camera sees it: what stands higher lies farther north. */

export interface Room {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
interface Spot {
  x: number;
  z: number;
}

/**
 * The middle of a tray that hides neither the fighting lands nor their dice: above both, else below both, else at the
 * edge that is farther from them. It stays in the free part of the picture and out of the corner of the small map.
 */
export function trayPlace(o: {
  /** Where both towers stand, and where the lands meet. */
  seats: readonly [Spot, Spot];
  front: Spot;
  /** Half the size of the tray (the wider of it and its banner), and the height of the banner on top. */
  w: number;
  h: number;
  head: number;
  /** What has to stay visible north and south of a seat. */
  north: number;
  south: number;
  free: Room;
  /** The small map in the lower right corner. */
  corner: { w: number; d: number };
}): Spot {
  const { seats, front, w, h, head, free, corner } = o,
    top = free.z0 + head + h,
    bottom = free.z1 - h,
    [p, q] = [Math.min(...seats.map((s) => s.z)), Math.max(...seats.map((s) => s.z))];
  const across = (z: number): number | null => {
    const last = (z + h > free.z1 - corner.d ? free.x1 - corner.w : free.x1) - w,
      first = free.x0 + w;
    return last < first ? null : Math.max(first, Math.min(last, front.x));
  };
  const above = p - o.north - h,
    below = q + o.south + head + h,
    places = [
      ...(above >= top ? [above] : []),
      ...(below <= bottom ? [below] : []),
      ...(p - top > bottom - q ? [top, bottom] : [bottom, top]),
    ];
  for (const z of places) {
    const x = across(z);
    if (x !== null) return { x, z };
  }
  return { x: (free.x0 + free.x1) / 2, z: top };
}
