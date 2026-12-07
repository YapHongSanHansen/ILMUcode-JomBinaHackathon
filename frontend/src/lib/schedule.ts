import { type PlanView, api } from "../api.ts";
import { buildPuasaPlan, loadPuasa } from "./puasa.ts";

/** The schedule the app runs on: the Puasa timetable when Puasa mode is on, otherwise the saved routine. */
export async function loadSchedule(userId: string): Promise<PlanView> {
  const puasa = loadPuasa();
  if (puasa.enabled) return buildPuasaPlan(puasa);
  return api.getPlan(userId);
}
