/**
 * ILMU's reminders, worked out on the device from the saved fasting routine.
 *
 * They fire while the app is open or running in the background (as an in-app banner, plus a system
 * notification when permission is given). Reminders while the app is fully closed would need the
 * backend to send web push; see frontend/README.md.
 */

import type { PlanView } from "../api.ts";
import { addDays, clock, isoDate } from "../time.ts";
import { type PuasaPlan, SAHUR_BEFORE_IMSAK, isPuasa, puasaDay } from "./puasa.ts";

export type ReminderKind = "open" | "first-meal" | "closing" | "fast" | "check-in" | "kept" | "sahur";

export type ReminderPrefs = { enabled: boolean } & Record<ReminderKind, boolean>;

export type Reminder = {
  id: string;
  kind: ReminderKind;
  at: Date;
  title: string;
  body: string;
  /** Where tapping the reminder takes the user. */
  action: "snap-first" | "log" | "eat" | "today";
};

export const REMINDER_LABELS: Record<ReminderKind, { title: string; description: string }> = {
  open: { title: "Window opens", description: "When it's time to break your fast" },
  "first-meal": { title: "Snap your first meal", description: "ILMU checks it for protein and balance" },
  closing: { title: "30 minutes left", description: "A last call before your fast starts" },
  fast: { title: "Fast starts", description: "When your eating window closes" },
  "check-in": { title: "Meal check-ins", description: "A nudge to log what you've eaten" },
  kept: { title: "Kept meals", description: "Before the meals you're keeping" },
  sahur: { title: "Sahur", description: "Puasa mode: a wake-up call before imsak" },
};

const PREFS_KEY = "bbm.reminders";
const FIRED_KEY = "bbm.reminders.fired";

export const DEFAULT_PREFS: ReminderPrefs = {
  enabled: false,
  open: true,
  "first-meal": true,
  closing: true,
  fast: true,
  "check-in": true,
  kept: true,
  sahur: true,
};

export function loadPrefs(): ReminderPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: ReminderPrefs): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new Event("bbm:reminders"));
}

function at(date: string, time: string, plusMinutes = 0): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min + plusMinutes);
}

/** Every reminder for today and tomorrow, in time order. */
export function remindersFor(plan: PlanView, name: string): Reminder[] {
  if (isPuasa(plan)) return puasaReminders(plan, name);
  const today = isoDate();
  const days = plan.plan.days.filter((d) => d.date === today || d.date === addDays(today, 1));
  const list: Reminder[] = [];
  for (const day of days) {
    const open = at(day.date, day.eatStart);
    const close = new Date(open.getTime() + day.eatingMinutes * 60_000);
    const closeTime = clock(`${close.getHours()}:${String(close.getMinutes()).padStart(2, "0")}`);
    list.push({
      id: `${day.date}:open`,
      kind: "open",
      at: open,
      title: `Selamat makan, ${name}`,
      body: `Your eating window is open until ${closeTime}. Break your fast gently: protein first.`,
      action: "eat",
    });
    list.push({
      id: `${day.date}:first-meal`,
      kind: "first-meal",
      at: new Date(open.getTime() + 15 * 60_000),
      title: "Snap your first meal",
      body: "Take a photo of your first plate. ILMU will check it has enough protein and suggest what to add.",
      action: "snap-first",
    });
    if (day.eatingMinutes > 240) {
      list.push({
        id: `${day.date}:check-in`,
        kind: "check-in",
        at: new Date(open.getTime() + Math.round(day.eatingMinutes / 2) * 60_000),
        title: "How's your eating going?",
        body: "Log what you've had so far. It takes a tap, and helps ILMU fit your routine to you.",
        action: "log",
      });
    }
    list.push({
      id: `${day.date}:closing`,
      kind: "closing",
      at: new Date(close.getTime() - 30 * 60_000),
      title: "30 minutes left to eat",
      body: "Last call. Something filling like ikan bakar or yong tau foo carries you through the fast.",
      action: "eat",
    });
    list.push({
      id: `${day.date}:fast`,
      kind: "fast",
      at: close,
      title: "Your fast starts now",
      body: `Water, plain tea and black coffee are fine. See you at ${clock(plan.plan.days.find((d) => d.date === addDays(day.date, 1))?.eatStart ?? day.eatStart)}.`,
      action: "today",
    });
    for (const kept of day.keptMeals) {
      list.push({
        id: `${day.date}:kept:${kept.label}`,
        kind: "kept",
        at: at(day.date, kept.time, -30),
        title: `${kept.label} in 30 minutes`,
        body: "Enjoy it. It's built into your routine, so there's nothing to make up for.",
        action: "today",
      });
    }
  }
  return list.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Puasa: days run maghrib to the next imsak, and there is no food or drink while fasting. */
function puasaReminders(plan: PuasaPlan, name: string): Reminder[] {
  const today = isoDate();
  // Include yesterday: its window holds tonight's sahur and this morning's imsak.
  const days = [-1, 0, 1].map((offset) => puasaDay(addDays(today, offset), plan.zone));
  const list: Reminder[] = [];
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  for (const day of days) {
    const maghrib = at(day.date, day.eatStart);
    const imsak = new Date(maghrib.getTime() + day.eatingMinutes * 60_000);
    list.push(
      {
        id: `${day.date}:puasa:pre-berbuka`,
        kind: "open",
        at: new Date(maghrib.getTime() - 30 * 60_000),
        title: "Berbuka in 30 minutes",
        body: "Plan a balanced plate now. At the bazaar, pick one treat and add sayur and soup.",
        action: "eat",
      },
      {
        id: `${day.date}:puasa:berbuka`,
        kind: "open",
        at: maghrib,
        title: `Selamat berbuka puasa, ${name}`,
        body: "Start with kurma and a glass of water, then your proper meal.",
        action: "eat",
      },
      {
        id: `${day.date}:puasa:first-meal`,
        kind: "first-meal",
        at: new Date(maghrib.getTime() + 20 * 60_000),
        title: "Snap your berbuka plate",
        body: "Take a photo of your main plate. ILMU will check it has enough protein after a long fast.",
        action: "snap-first",
      },
      {
        id: `${day.date}:puasa:sahur`,
        kind: "sahur",
        at: new Date(imsak.getTime() - SAHUR_BEFORE_IMSAK * 60_000),
        title: "Time for sahur",
        body: `Imsak is at ${clock(hhmm(imsak))}. Eat slow-release food and drink plenty of water: oats, eggs, nasi with ikan and sayur.`,
        action: "eat",
      },
      {
        id: `${day.date}:puasa:closing`,
        kind: "closing",
        at: new Date(imsak.getTime() - 10 * 60_000),
        title: "Imsak in 10 minutes",
        body: "Finish your food and have one last glass of water.",
        action: "today",
      },
      {
        id: `${day.date}:puasa:imsak`,
        kind: "fast",
        at: imsak,
        title: "Imsak. Puasa begins",
        body: `No food or drink until berbuka at ${clock(puasaDay(addDays(day.date, 1), plan.zone).eatStart)}. Semoga dipermudahkan.`,
        action: "today",
      },
    );
  }
  return list.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export function wasFired(id: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]") as string[]).includes(id);
  } catch {
    return false;
  }
}

export function markFired(id: string): void {
  let fired: string[] = [];
  try {
    fired = JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]");
  } catch {
    /* start fresh */
  }
  localStorage.setItem(FIRED_KEY, JSON.stringify([...fired, id].slice(-60)));
}

export function notificationsSupported(): boolean {
  return "Notification" in window;
}

/** Show a system notification, through the service worker where there is one (required on Android). */
export async function showSystemNotification(reminder: Pick<Reminder, "id" | "title" | "body" | "action">): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const options: NotificationOptions = { body: reminder.body, tag: reminder.id, icon: "/icon.svg", badge: "/icon.svg", data: { action: reminder.action } };
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (registration) await registration.showNotification(reminder.title, options);
  else new Notification(reminder.title, options);
}
