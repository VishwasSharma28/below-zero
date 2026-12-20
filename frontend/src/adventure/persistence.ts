import type { World } from "./types";
const slot = "below-zero:signal:1";
const base =
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000") +
  "/api/adventure/";
export function load(): World | null {
  try {
    return JSON.parse(localStorage.getItem(slot) || "null");
  } catch {
    return null;
  }
}
export async function resume(w: World) {
  try {
    const res = await fetch(base + w.id, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const remote: World = await res.json();
      if (remote.revision > w.revision) return remote;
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
  try {
    localStorage.setItem(slot, body);
  } catch {
    notify("Local save failed");
    sync = true;
  }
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
            ? "Saved"
            : res.status === 409
              ? "Save conflict"
              : "Local save",
        ),
      )
      .catch(() => notify("Local save"));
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
