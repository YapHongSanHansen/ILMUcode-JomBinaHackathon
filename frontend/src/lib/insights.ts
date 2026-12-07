/** ILMU's check-in on how the user has been eating, worked out from logged meals and the routine. */

import type { Habits, Meal, PlanView } from "../api.ts";
import { addDays, isoDate } from "../time.ts";

export type CheckIn = {
  headline: string;
  lines: { tone: "good" | "watch" | "info"; text: string }[];
  inWindow: number;
  outside: number;
  streak: number;
  mealsToday: number;
  hoursSinceLastMeal: number | null;
};

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Whether a meal fell inside that day's eating window (or the previous day's, for windows past midnight). */
function insideWindow(meal: Meal, plan: PlanView | null): boolean | null {
  const date = meal.eatenAt.slice(0, 10);
  const minute = toMin(meal.eatenAt.slice(11, 16));
  const windowFor = (d: string) => {
    const day = plan?.plan.days.find((p) => p.date === d);
    if (day) return { start: toMin(day.eatStart), length: day.eatingMinutes };
    if (plan) return { start: toMin(plan.plan.defaultWindow.start), length: plan.plan.eatingHours * 60 };
    return null;
  };
  const today = windowFor(date);
  if (!today) return null;
  if (minute >= today.start && minute < today.start + today.length) return true;
  const yesterday = windowFor(addDays(date, -1));
  return !!yesterday && minute + 1440 < yesterday.start + yesterday.length;
}

export function checkIn(meals: Meal[], habits: Habits | null, plan: PlanView | null, name: string): CheckIn {
  const today = isoDate();
  let inWindow = 0;
  let outside = 0;
  for (const meal of meals) {
    const inside = insideWindow(meal, plan);
    if (inside === true) inWindow++;
    else if (inside === false) outside++;
  }

  const days = new Set(meals.map((m) => m.eatenAt.slice(0, 10)));
  let streak = 0;
  for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) streak++;

  const todays = meals.filter((m) => m.eatenAt.startsWith(today)).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
  const last = todays.at(-1);
  const now = new Date();
  const hoursSinceLastMeal = last ? Math.round(((now.getHours() * 60 + now.getMinutes() - toMin(last.eatenAt.slice(11, 16))) / 60) * 10) / 10 : null;

  const lines: CheckIn["lines"] = [];
  const total = inWindow + outside;
  if (total > 0) {
    const share = Math.round((inWindow / total) * 100);
    lines.push(
      share >= 80
        ? { tone: "good", text: `${inWindow} of ${total} meals inside your eating window this week. That's the habit that moves your waist.` }
        : { tone: "watch", text: `${outside} of ${total} meals landed outside your window. Try moving the earliest or latest one inside it.` },
    );
  }
  if (habits && habits.lateNightDays > 0) {
    lines.push({ tone: "watch", text: `Late meals after 10pm on ${habits.lateNightDays} day${habits.lateNightDays > 1 ? "s" : ""}. If they're for friends, add them as kept meals so your routine plans around them.` });
  }
  const photoMeals = meals.filter((m) => m.kcalMin !== null);
  if (photoMeals.length >= 2) {
    const avg = Math.round(photoMeals.reduce((t, m) => t + ((m.kcalMin ?? 0) + (m.kcalMax ?? 0)) / 2, 0) / photoMeals.length / 10) * 10;
    lines.push({ tone: "info", text: `Your estimated meals average about ${avg} kcal each.` });
  }
  if (streak >= 2) lines.push({ tone: "good", text: `${streak}-day logging streak. Keep it going.` });
  if (meals.length === 0) lines.push({ tone: "info", text: "Log a few meals and ILMU will tell you how your eating lines up with your routine." });

  const headline =
    meals.length === 0
      ? `Let's see how you eat, ${name}`
      : total > 0 && inWindow / total >= 0.8
        ? `You're on rhythm, ${name}`
        : outside > inWindow
          ? "Let's tighten the window"
          : "Good start this week";

  return { headline, lines: lines.slice(0, 3), inWindow, outside, streak, mealsToday: todays.length, hoursSinceLastMeal };
}
