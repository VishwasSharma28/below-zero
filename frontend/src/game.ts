import { create } from "zustand";
export const jobs = {
  Repair: "Boost heat by 12° (Marcus 20°) for 3 wood",
  Treat: "Heal the weakest by 20 (Elena 36) for 1 medicine",
  Hunt: "Bring back 7 food (Victor 12)",
  Explore: "Find 3 fuel (Sofia 6) and recover any cache",
  Gather: "Collect 7 wood (Noah 12)",
  Rest: "Recover 50 fatigue",
};
export type Job = keyof typeof jobs;
export type Crew = {
  id: string;
  name: string;
  role: string;
  personality: string;
  skill: Job;
  health: number;
  hunger: number;
  warmth: number;
  morale: number;
  trust: number;
  fatigue: number;
  alive: boolean;
};
export type Plan = {
  jobs: Record<string, Job>;
  fuel: number;
  wood: number;
  rations: number;
  admit: boolean;
};
type Stock = { food: number; wood: number; fuel: number; medicine: number };
type Report = {
  day: number;
  event: string;
  weather: string;
  temperature: number;
  plan: Plan;
  source: string;
  notes: string[];
  changes: Stock;
  reactions: {
    character_id: string;
    decision: string;
    proposed_action: Job;
    reason: string;
    dialogue: string;
  }[];
};
export type Game = {
  day: number;
  version: number;
  game_id: string;
  status: string;
  reason: string;
  temperature: number;
  weather: string;
  event: string;
  resources: Stock;
  survivors: Crew[];
  pending: Plan | null;
  history: Report[];
};
export const events: Record<string, string> = {
  "Supply cache": "Send an explorer for 10 food, 8 wood and 3 medicine.",
  Blizzard:
    "Outside jobs yield half and cost 16 warmth. Marcus and Noah refuse field work.",
  "Heater failure":
    "The broken heater costs 20 warmth. Assign repairs to offset it.",
  "Food shortage":
    "Spoiled stores add 18 hunger to everyone. Increase rations.",
  "Survivor conflict":
    "An argument costs 22 morale and trust. Keep people fed and in familiar roles.",
  Illness: "One survivor will lose 35 health. Assign a medic to help.",
  "Stranded traveller":
    "Offer shelter for 4 food to gain 15 morale and trust, or lose 8 of each.",
};
export const key = "below-zero-save";
const base =
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000") + "/api/game/";
async function api(path: string, body?: object): Promise<Game> {
  const res = await fetch(
    base + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check your assignments and supplies.",
    );
  localStorage.setItem(key, data.game_id);
  return data;
}
type State = {
  game?: Game;
  error: string;
  busy: boolean;
  run: (path: string, plan?: Plan) => Promise<void>;
};
export const useGame = create<State>((set, get) => ({
  error: "",
  busy: false,
  async run(path, plan) {
    if (get().busy) return;
    set({ busy: true, error: "" });
    try {
      if (!plan) {
        set({ game: await api(path, path === "create" ? {} : undefined) });
        return;
      }
      let g = get().game!;
      const turn = () => ({ day: g.day, version: g.version });
      if (!g.pending) {
        g = await api(path + "/action", { ...plan, ...turn() });
        set({ game: g });
      }
      set({ game: await api(path + "/next-day", turn()) });
    } catch (e) {
      set({
        error:
          e instanceof TypeError
            ? "Cannot reach the outpost. Check the API connection."
            : String(e),
      });
    } finally {
      set({ busy: false });
    }
  },
}));
