/**
 * Puasa (Ramadan) mode: no food or drink from imsak until maghrib.
 *
 * Times are calculated on the device with the standard solar formulas and JAKIM's conventions:
 * Subuh at the sun 20° below the horizon, Maghrib at sunset (0.833°), a 2-minute safety margin
 * (ihtiyati) on both, and Imsak 10 minutes before Subuh. They can differ from JAKIM's published
 * e-Solat timetable by a few minutes, so the app labels them as approximate.
 *
 * The timetable is shaped like the backend's PlanView, so the dial, timeline, reminders and
 * suggestions all work unchanged.
 */

import type { PlanDay, PlanView } from "../api.ts";
import { WEEKDAYS, addDays, isoDate, parseDate } from "../time.ts";

export type Zone = { id: string; name: string; state: string; lat: number; lng: number };

export const ZONES: Zone[] = [
  { id: "kl", name: "Kuala Lumpur", state: "WP Kuala Lumpur, Selangor", lat: 3.139, lng: 101.687 },
  { id: "penang", name: "George Town", state: "Pulau Pinang, Kedah, Perlis", lat: 5.4141, lng: 100.3288 },
  { id: "ipoh", name: "Ipoh", state: "Perak", lat: 4.5975, lng: 101.0901 },
  { id: "jb", name: "Johor Bahru", state: "Johor, Melaka", lat: 1.4927, lng: 103.7414 },
  { id: "kuantan", name: "Kuantan", state: "Pahang, Terengganu", lat: 3.8077, lng: 103.326 },
  { id: "kb", name: "Kota Bharu", state: "Kelantan", lat: 6.1254, lng: 102.2381 },
  { id: "kuching", name: "Kuching", state: "Sarawak", lat: 1.5535, lng: 110.3593 },
  { id: "kk", name: "Kota Kinabalu", state: "Sabah", lat: 5.9804, lng: 116.0735 },
];

export type PuasaSettings = { enabled: boolean; zone: string };

const KEY = "bbm.puasa";

export function loadPuasa(): PuasaSettings {
  try {
    return { enabled: false, zone: "kl", ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { enabled: false, zone: "kl" };
  }
}

export function savePuasa(settings: PuasaSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
  // The dial, routine and reminders all reload on this.
  window.dispatchEvent(new Event("bbm:plan"));
}

export function zoneOf(id: string): Zone {
  return ZONES.find((z) => z.id === id) ?? ZONES[0];
}

// ---------------------------------------------------------------- solar calculation

const RAD = Math.PI / 180;
const fix = (a: number, b: number) => ((a % b) + b) % b;

/** Imsak, Subuh and Maghrib for a date, in minutes since local midnight (Malaysia is UTC+8 all year). */
export function prayerMinutes(date: string, zone: Zone): { imsak: number; subuh: number; maghrib: number } {
  const [y, m, d] = date.split("-").map(Number);
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  const days = jdn - zone.lng / 360 - 2451545.0;

  const g = fix(357.529 + 0.98560028 * days, 360);
  const q = fix(280.459 + 0.98564736 * days, 360);
  const l = fix(q + 1.915 * Math.sin(g * RAD) + 0.02 * Math.sin(2 * g * RAD), 360);
  const e = 23.439 - 0.00000036 * days;
  const ra = fix(Math.atan2(Math.cos(e * RAD) * Math.sin(l * RAD), Math.cos(l * RAD)) / RAD / 15, 24);
  const decl = Math.asin(Math.sin(e * RAD) * Math.sin(l * RAD)) / RAD;
  const eqTime = q / 15 - ra;
  const dhuhr = 12 + 8 - zone.lng / 15 - eqTime;
  const hourAngle = (angle: number) =>
    Math.acos((-Math.sin(angle * RAD) - Math.sin(decl * RAD) * Math.sin(zone.lat * RAD)) / (Math.cos(decl * RAD) * Math.cos(zone.lat * RAD))) / RAD / 15;

  const subuh = Math.round((dhuhr - hourAngle(20)) * 60) + 2;
  const maghrib = Math.round((dhuhr + hourAngle(0.833)) * 60) + 2;
  return { imsak: subuh - 10, subuh, maghrib };
}

export const toTime = (minutes: number) => {
  const m = fix(Math.round(minutes), 1440);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** How long before imsak the sahur reminder and marker sit. */
export const SAHUR_BEFORE_IMSAK = 50;

// ---------------------------------------------------------------- timetable as a plan

export function puasaDay(date: string, zone: Zone): PlanDay {
  const today = prayerMinutes(date, zone);
  const tomorrow = prayerMinutes(addDays(date, 1), zone);
  const eatingMinutes = 1440 - today.maghrib + tomorrow.imsak;
  return {
    date,
    weekday: WEEKDAYS[parseDate(date).getDay()],
    eatStart: toTime(today.maghrib),
    eatEnd: toTime(tomorrow.imsak),
    eatEndsNextDay: true,
    eatingHours: Math.round((eatingMinutes / 60) * 10) / 10,
    eatingMinutes,
    fastHoursBefore: Math.round(((today.maghrib - today.imsak) / 60) * 10) / 10,
    keptMeals: [
      { label: "Berbuka", time: toTime(today.maghrib) },
      { label: "Sahur", time: toTime(tomorrow.imsak - SAHUR_BEFORE_IMSAK) },
    ],
    status: "standard",
    shortFast: false,
    notes: [`Imsak ${toTime(today.imsak)} · Subuh ${toTime(today.subuh)} · Maghrib ${toTime(today.maghrib)}`],
  };
}

export type PuasaPlan = PlanView & { mode: "puasa"; zone: Zone };

export function buildPuasaPlan(settings: PuasaSettings, days = 7): PuasaPlan {
  const zone = zoneOf(settings.zone);
  const start = isoDate();
  const list = Array.from({ length: days }, (_, i) => puasaDay(addDays(start, i), zone));
  const yesterday = puasaDay(addDays(start, -1), zone);

  // Where "now" falls: yesterday's window still runs until this morning's imsak.
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const windows = [yesterday, ...list].map((d, i) => {
    const startAbs = (i - 1) * 1440 + Number(d.eatStart.slice(0, 2)) * 60 + Number(d.eatStart.slice(3));
    return { start: startAbs, end: startAbs + d.eatingMinutes };
  });
  const at = (abs: number) => ({ date: addDays(start, Math.floor(abs / 1440)), time: toTime(abs) });
  const current = windows.find((w) => nowMin >= w.start && nowMin < w.end);
  const next = windows.find((w) => w.start > nowMin)!;
  const moment: PlanView["now"] = current
    ? { state: "eating", until: at(current.end), minutesRemaining: current.end - nowMin }
    : { state: "fasting", until: at(next.start), minutesRemaining: next.start - nowMin };

  const fastHours = list.map((d) => d.fastHoursBefore ?? 0);
  return {
    mode: "puasa",
    zone,
    id: `puasa-${start}`,
    createdAt: new Date().toISOString(),
    plan: {
      startDate: start,
      fastingHours: 14,
      eatingHours: list[0].eatingHours,
      defaultWindow: { start: list[0].eatStart, end: list[0].eatEnd },
      days: list,
      summary: {
        averageFastHours: Math.round((fastHours.reduce((a, b) => a + b, 0) / fastHours.length) * 10) / 10,
        daysOnTarget: list.length,
        totalDays: list.length,
      },
    },
    coachNote: null,
    now: moment,
  };
}

export function isPuasa(plan: PlanView | null): plan is PuasaPlan {
  return !!plan && (plan as Partial<PuasaPlan>).mode === "puasa";
}
