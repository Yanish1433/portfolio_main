// Live control of a running loop (spatial beds: waterfall, pond, market, rain). The builder in synth.ts registers a setter when it
// starts; ambience.ts calls setLoopLevel() ~10x/s. Levels set before the loop exists are remembered and applied on registration.
type Ctl = (level: number, open: number) => void;
const ctls = new Map<string, Ctl>();
const last = new Map<string, [number, number]>();

export function registerCtl(id: string, fn: Ctl): () => void {
  ctls.set(id, fn);
  const l = last.get(id);
  fn(l ? l[0] : 0, l ? l[1] : 0);
  return () => {
    if (ctls.get(id) === fn) ctls.delete(id);
  };
}
/** level 0..1 (loop gain trim), open 0..1 (low-pass opens as the source gets closer). */
export function setLoopLevel(id: string, level: number, open = level): void {
  const l = last.get(id);
  if (l) {
    l[0] = level;
    l[1] = open;
  } else last.set(id, [level, open]);
  ctls.get(id)?.(level, open);
}
