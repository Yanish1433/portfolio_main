// Optional real recordings (public/audio/*.m4a): fetched and decoded lazily, ONE at a time in idle time.
// Until a file is decoded (or if it is missing), the engine plays the synth recipe of the same id.
const cache = new Map<string, AudioBuffer | null>();
let queue: string[] = [];
let busy = false;

export const bufferFor = (url: string): AudioBuffer | null => cache.get(url) ?? null;

function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  // promise form first; old Safari only has the callback form
  return new Promise((resolve, reject) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, reject);
      if (p && typeof p.then === "function") p.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 });
  else window.setTimeout(fn, 200);
};

/** Queue urls for loading (already known ones are skipped). */
export function preload(ctx: BaseAudioContext, urls: string[]) {
  queue = queue.concat(urls.filter((u) => !cache.has(u) && !queue.includes(u)));
  if (busy || !queue.length) return;
  busy = true;
  const next = () => {
    const url = queue.shift();
    if (!url) {
      busy = false;
      return;
    }
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((d) => decode(ctx, d))
      .then((b) => cache.set(url, b))
      .catch(() => cache.set(url, null))
      .finally(() => idle(next));
  };
  idle(next);
}

/** A random variant that is never the same as the previous one (when there is a choice). `rnd` is injectable for tests. */
export function pickVariant(files: string[], prev?: string, rnd: () => number = Math.random): string | null {
  if (!files.length) return null;
  const pool = files.length > 1 ? files.filter((f) => f !== prev) : files;
  return pool[Math.floor(rnd() * pool.length)];
}
