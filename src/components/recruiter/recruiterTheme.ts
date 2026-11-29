// step41: /recruiter has no clock. Two states only, Night (default) or Day, remembered per device in its OWN key
// (never the town's "world-time"). The pre-paint script and the switch share these values.
export const RECRUITER_THEME_KEY = "recruiter-theme-v1";
export type RecruiterTheme = "night" | "day";

/** What the saved value means. Anything unknown (or no value) is night. */
export function parseRecruiterTheme(v: string | null | undefined): RecruiterTheme {
  return v === "day" ? "day" : "night";
}

/** Same numbers the old clock gave at 22:00 / 12:00: night glow 1, day glow 0. Minutes feed the "world-time" listeners. */
export const THEME_LOOK: Record<RecruiterTheme, { glow: number; tod: "night" | "day"; minutes: number }> = {
  night: { glow: 1, tod: "night", minutes: 1320 },
  day: { glow: 0, tod: "day", minutes: 720 },
};

export function readSavedTheme(storage: Pick<Storage, "getItem"> | null): RecruiterTheme {
  try {
    return parseRecruiterTheme(storage?.getItem(RECRUITER_THEME_KEY));
  } catch {
    return "night";
  }
}

export function saveTheme(storage: Pick<Storage, "setItem"> | null, t: RecruiterTheme): void {
  try {
    storage?.setItem(RECRUITER_THEME_KEY, t);
  } catch {
    /* blocked storage: the choice just lasts for this visit */
  }
}

/** Put the look on the wrapper (data-theme, data-tod, --glow) and tell [data-time-root] listeners. Never touches <html> or the town's key. */
export function applyRecruiterTheme(el: HTMLElement | null, t: RecruiterTheme): void {
  const look = THEME_LOOK[t];
  if (el) {
    el.dataset.theme = t;
    el.dataset.tod = look.tod;
    el.style.setProperty("--glow", String(look.glow));
  }
  window.dispatchEvent(new CustomEvent("world-time", { detail: look.minutes }));
}

/**
 * Inline, runs before first paint as a child of the recruiter wrapper: data-theme / data-tod / --glow from the saved choice
 * (night when none), plus data-cover ("seen" when this session already opened the book or the URL names a page).
 */
export const RECRUITER_THEME_SCRIPT = `(function(){try{var d=document.currentScript.parentElement;var t="night";try{if(localStorage.getItem("${RECRUITER_THEME_KEY}")==="day")t="day"}catch(e){}var cv="new";try{if(sessionStorage.getItem("book-cover")==="1")cv="seen"}catch(e){}if(location.hash.length>1)cv="seen";d.dataset.theme=t;d.dataset.tod=t;d.dataset.cover=cv;d.style.setProperty("--glow",t==="night"?"1":"0")}catch(e){}})();`;
