import { hydrate } from "./logistics";
import type { World } from "./types";
const active = "below-zero:active-camp";
export let slot = 1;
try {
  const last = Number(localStorage.getItem(active));
  if ([1, 2, 3].includes(last)) slot = last;
} catch {
  /* Private browsing may block storage. */
}
export function chooseSlot(n: number) {
  slot = n;
  try {
    localStorage.setItem(active, String(n));
  } catch {
    /* keep session selection */
  }
}
const key = (n = slot) => "below-zero:camp:" + n;
const base =
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000") +
  "/api/adventure/";
export function load(n = slot): World | null {
  try {
    const w = JSON.parse(localStorage.getItem(key(n)) || "null");
    if (
      !w ||
      typeof w.id !== "string" ||
      w.crew?.length !== 5 ||
      !w.stock ||
      !Array.isArray(w.items)
    )
      return null;
    return hydrate(w);
  } catch {
    return null;
  }
}
export async function resume(w: World) {
  try {
    const res = await fetch(base + w.id, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const remote: World = await res.json();
      if (remote.id === w.id && remote.revision > w.revision)
        return hydrate(remote);
    }
  } catch {
    /* Local save remains playable. */
  }
  return w;
}
export function checkpoint(
  w: World,
  sync: boolean,
  notify: (status: string) => void,
) {
  w.revision++;
  const body = JSON.stringify(w);
  let local = true;
  try {
    localStorage.setItem(key(), body);
  } catch {
    local = false;
    notify("Local save failed");
    sync = true;
  }
  if (!sync) notify("Saved locally");
  if (sync)
    fetch(base + w.id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: body.length < 59000,
      signal: AbortSignal.timeout(6000),
    })
      .then((res) =>
        notify(
          res.ok
            ? local
              ? "Saved"
              : "Remote only · storage unavailable"
            : res.status === 409
              ? "Save conflict"
              : local
                ? "Local save"
                : "Save failed",
        ),
      )
      .catch(() => notify(local ? "Local save" : "Save failed"));
}

export async function conversation(w: World, speaker: string, weather: string) {
  const scene = {
    speaker,
    weather,
    day: w.day,
    stock: w.stock,
    critical: w.crew.filter((p) => p.health && p.health < 55).length,
    watch: w.crew.some((p) => p.action === "Watch"),
    signal: !!w.flags.tower,
  };
  const response = await fetch(base + w.id + "/fire", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(scene),
    signal: AbortSignal.timeout(7500),
  });
  if (!response.ok) throw Error("Campfire unavailable");
  return response.json() as Promise<{ line: string; source: string }>;
}
export function deleteSlot(n: number) {
  try {
    localStorage.removeItem(key(n));
    return true;
  } catch {
    return false;
  }
}
