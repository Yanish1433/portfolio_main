// Positional sound spots (waterfall, pond, bells...). 29b only stores them; the 29c ambience layer reads listSpots().
export interface Spot {
  id: string;
  x: number;
  z: number;
  radius: number;
}
const spots = new Map<string, Spot>();

/** Register a spot once at mount; returns the unregister function. */
export function registerSpot(id: string, pos: { x: number; z: number }, radius: number): () => void {
  spots.set(id, { id, x: pos.x, z: pos.z, radius });
  return () => void spots.delete(id);
}
export const listSpots = (): Spot[] => Array.from(spots.values());
