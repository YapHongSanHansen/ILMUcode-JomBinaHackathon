/**
 * Builds a daily eating window around the meals a user wants to keep.
 *
 * The rule of thumb: kept meals always win. The planner moves the eating window so the
 * fasts on either side of a kept meal stay as close to the target as it can, and says so
 * plainly when a fast has to be shorter.
 */

import {
  MINUTES_PER_DAY,
  WEEKDAY_NAMES,
  addDays,
  dayOfWeek,
  daysBetween,
  minutesToTime,
  timeToMinutes,
} from "../time.ts";

export const FASTING_HOURS = [12, 14, 16] as const;
export type FastingHours = (typeof FASTING_HOURS)[number];

export type KeptMeal = {
  label: string;
  /** "HH:MM" */
  time: string;
  durationMin: number;
  /** 0 = Sunday … 6 = Saturday, for a meal that repeats weekly. Null for a one-off. */
  dayOfWeek: number | null;
  /** "YYYY-MM-DD" for a one-off meal. Null for a weekly meal. */
  date: string | null;
};

export type PlanInput = {
  startDate: string;
  days: number;
  fastingHours: FastingHours;
  keptMeals: KeptMeal[];
  /** Typical time of the last meal of the day, in minutes since midnight, when known. */
  usualLastMealMinutes?: number | null;
};

export type DayStatus = "standard" | "shifted" | "extended";

export type PlanDay = {
  date: string;
  weekday: string;
  eatStart: string;
  eatEnd: string;
  /** True when the eating window runs past midnight. */
  eatEndsNextDay: boolean;
  eatingHours: number;
  eatingMinutes: number;
  /** Length of the fast leading into this day's window. Null on the first day. */
  fastHoursBefore: number | null;
  keptMeals: { label: string; time: string }[];
  status: DayStatus;
  /** True when the fast before this window is shorter than the target. */
  shortFast: boolean;
  notes: string[];
};

export type Plan = {
  startDate: string;
  fastingHours: FastingHours;
  eatingHours: number;
  defaultWindow: { start: string; end: string };
  days: PlanDay[];
  summary: { averageFastHours: number | null; daysOnTarget: number; totalDays: number };
};

/** Never plan an eating window shorter than this, however late the previous day ran. */
const MIN_WINDOW_MIN = 6 * 60;
const DEFAULT_END_MIN = 20 * 60;

function mealsOn(date: string, keptMeals: KeptMeal[]): KeptMeal[] {
  const weekday = dayOfWeek(date);
  return keptMeals
    .filter((meal) => (meal.date ? meal.date === date : meal.dayOfWeek === weekday))
    .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
}

function span(meals: KeptMeal[]): { lo: number; hi: number } | null {
  if (meals.length === 0) return null;
  const starts = meals.map((meal) => timeToMinutes(meal.time));
  const ends = meals.map((meal) => timeToMinutes(meal.time) + meal.durationMin);
  return { lo: Math.min(...starts), hi: Math.max(...ends) };
}

function defaultWindowEnd(usualLastMealMinutes: number | null | undefined): number {
  if (usualLastMealMinutes == null) return DEFAULT_END_MIN;
  // Allow half an hour to finish the meal, round up to the half hour, keep it in the evening.
  const rounded = Math.ceil((usualLastMealMinutes + 30) / 30) * 30;
  return Math.min(Math.max(rounded, 18 * 60), 21 * 60);
}

function hours(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}

function joinLabels(meals: KeptMeal[]): string {
  const labels = meals.map((meal) => meal.label);
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

export function buildPlan(input: PlanInput): Plan {
  const fastMin = input.fastingHours * 60;
  const windowMin = MINUTES_PER_DAY - fastMin;
  const defaultEnd = defaultWindowEnd(input.usualLastMealMinutes);
  const defaultStart = defaultEnd - windowMin;

  const days: PlanDay[] = [];
  /** End of the previous day's window, in minutes since the start of day 0. */
  let previousEndAbs: number | null = null;

  for (let index = 0; index < input.days; index++) {
    const date = addDays(input.startDate, index);
    const offset = index * MINUTES_PER_DAY;
    const todayMeals = mealsOn(date, input.keptMeals);
    const tomorrowMeals = mealsOn(addDays(date, 1), input.keptMeals);
    const today = span(todayMeals);
    const tomorrow = span(tomorrowMeals);

    // Both limits are in minutes since this day's midnight.
    const earliestStart = previousEndAbs === null ? -Infinity : previousEndAbs + fastMin - offset;
    const latestEnd = tomorrow ? MINUTES_PER_DAY + tomorrow.lo - fastMin : Infinity;

    // 1. Start from the usual window, pushed later if yesterday ran late.
    let start = Math.max(defaultStart, earliestStart);
    let end = Math.min(start + windowMin, Math.max(defaultEnd, start + MIN_WINDOW_MIN));
    const usualEnd = end;

    // 2. Finish earlier when tomorrow has an early kept meal, to protect that fast.
    if (latestEnd < end) {
      end = latestEnd;
      start = Math.max(earliestStart, end - windowMin);
      if (end - start < MIN_WINDOW_MIN) end = start + MIN_WINDOW_MIN;
    }

    // 3. Stretch or slide the window so it covers today's kept meals.
    if (today) {
      if (today.hi - today.lo >= windowMin) {
        start = today.lo;
        end = today.hi;
      } else {
        if (today.lo < start) {
          start = today.lo;
          end = Math.max(today.hi, Math.min(end, start + windowMin));
        }
        if (today.hi > end) {
          end = today.hi;
          start = Math.min(today.lo, Math.max(start, end - windowMin));
        }
      }
    }

    // Notes describe the window that was finally chosen, not the steps taken to get there.
    const notes: string[] = [];
    if (today) notes.push(`Built around ${joinLabels(todayMeals)}.`);
    if (start > defaultStart && start <= earliestStart) {
      notes.push("Starting later because yesterday's eating ended late.");
    }
    if (latestEnd < usualEnd && end < usualEnd) {
      const tomorrowLabels = joinLabels(tomorrowMeals);
      notes.push(
        end <= latestEnd
          ? `Finishing earlier so you still get a ${input.fastingHours}-hour fast before ${tomorrowLabels} tomorrow.`
          : `Finishing earlier to keep the fast before ${tomorrowLabels} tomorrow as long as possible.`,
      );
    }

    const fastBefore = previousEndAbs === null ? null : offset + start - previousEndAbs;
    const shortFast = fastBefore !== null && fastBefore < fastMin;
    const extended = end - start > windowMin;
    const status: DayStatus = extended
      ? "extended"
      : start === defaultStart && end === defaultEnd
        ? "standard"
        : "shifted";

    if (extended) {
      notes.push(`A longer eating day (${hours(end - start)} hours) so nothing you want to keep is left out.`);
    }
    if (shortFast && fastBefore !== null) {
      notes.push(
        `The fast before today is ${hours(fastBefore)} hours, shorter than your ${input.fastingHours}-hour target. That is fine: the routine picks up again afterwards.`,
      );
    }
    if (notes.length === 0) notes.push("Your usual eating window.");

    days.push({
      date,
      weekday: WEEKDAY_NAMES[dayOfWeek(date)] ?? "",
      eatStart: minutesToTime(start),
      eatEnd: minutesToTime(end),
      eatEndsNextDay: end >= MINUTES_PER_DAY,
      eatingHours: hours(end - start),
      eatingMinutes: end - start,
      fastHoursBefore: fastBefore === null ? null : hours(fastBefore),
      keptMeals: todayMeals.map((meal) => ({ label: meal.label, time: meal.time })),
      status,
      shortFast,
      notes,
    });
    previousEndAbs = offset + end;
  }

  const fasts = days.map((day) => day.fastHoursBefore).filter((value): value is number => value !== null);
  return {
    startDate: input.startDate,
    fastingHours: input.fastingHours,
    eatingHours: 24 - input.fastingHours,
    defaultWindow: { start: minutesToTime(defaultStart), end: minutesToTime(defaultEnd) },
    days,
    summary: {
      averageFastHours: fasts.length
        ? Math.round((fasts.reduce((sum, value) => sum + value, 0) / fasts.length) * 10) / 10
        : null,
      daysOnTarget: days.filter((day) => !day.shortFast).length,
      totalDays: days.length,
    },
  };
}

export type PlanMoment =
  | { state: "eating"; until: { date: string; time: string }; minutesRemaining: number }
  | { state: "fasting"; until: { date: string; time: string }; minutesRemaining: number }
  | { state: "outside_plan" };

/** Whether the user should be eating or fasting at a given local date and time. */
export function planMoment(plan: Plan, now: { date: string; time: string }): PlanMoment {
  const nowAbs = daysBetween(plan.startDate, now.date) * MINUTES_PER_DAY + timeToMinutes(now.time);
  const windows = plan.days.map((day, index) => {
    const offset = index * MINUTES_PER_DAY;
    const start = offset + timeToMinutes(day.eatStart);
    return { start, end: start + day.eatingMinutes };
  });
  const toMoment = (abs: number) => ({
    date: addDays(plan.startDate, Math.floor(abs / MINUTES_PER_DAY)),
    time: minutesToTime(abs),
  });

  const current = windows.find((window) => nowAbs >= window.start && nowAbs < window.end);
  if (current) {
    return { state: "eating", until: toMoment(current.end), minutesRemaining: current.end - nowAbs };
  }
  const next = windows.find((window) => window.start > nowAbs);
  if (!next || nowAbs < 0) return { state: "outside_plan" };
  return { state: "fasting", until: toMoment(next.start), minutesRemaining: next.start - nowAbs };
}

export type HabitSummary = {
  daysLogged: number;
  mealsLogged: number;
  averageFirstMeal: string | null;
  averageLastMeal: string | null;
  /** Median time of the last meal of the day, in minutes since midnight. */
  usualLastMealMinutes: number | null;
  averageEatingWindowHours: number | null;
  /** Days where the last meal was at 22:00 or later. */
  lateNightDays: number;
};

/** A meal before 04:00 counts as the end of the previous day, not an early breakfast. */
const DAY_ROLLOVER_MIN = 4 * 60;
const LATE_NIGHT_MIN = 22 * 60;

/** Summarise logged meals. `eatenAt` values are local "YYYY-MM-DDTHH:MM" strings. */
export function summariseHabits(eatenAt: string[]): HabitSummary {
  const byDay = new Map<string, number[]>();
  for (const stamp of eatenAt) {
    let date = stamp.slice(0, 10);
    let minutes = timeToMinutes(stamp.slice(11, 16));
    if (minutes < DAY_ROLLOVER_MIN) {
      date = addDays(date, -1);
      minutes += MINUTES_PER_DAY;
    }
    byDay.set(date, [...(byDay.get(date) ?? []), minutes]);
  }
  const firsts: number[] = [];
  const lasts: number[] = [];
  for (const times of byDay.values()) {
    firsts.push(Math.min(...times));
    lasts.push(Math.max(...times));
  }
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  };
  const hasData = byDay.size > 0;
  return {
    daysLogged: byDay.size,
    mealsLogged: eatenAt.length,
    averageFirstMeal: hasData ? minutesToTime(average(firsts)) : null,
    averageLastMeal: hasData ? minutesToTime(average(lasts)) : null,
    usualLastMealMinutes: hasData ? Math.round(median(lasts)) : null,
    averageEatingWindowHours: hasData
      ? hours(average(lasts.map((last, index) => last - firsts[index]!)))
      : null,
    lateNightDays: lasts.filter((last) => last >= LATE_NIGHT_MIN).length,
  };
}
