import type { Hono } from "hono";
import { z } from "zod";
import { COACH_NOTE_REQUEST, coachSystemPrompt } from "../coach.ts";
import { FASTING_HOURS, buildPlan, planMoment, summariseHabits } from "../domain/fasting.ts";
import { AppError, notFound, parseInput } from "../errors.ts";
import { type Deps, coachContext, profileView, readJson, requireUser } from "../http.ts";
import {
  addMeal,
  deleteMeal,
  latestPlan,
  listKeptMeals,
  listMeals,
  replaceKeptMeals,
  savePlan,
  updateUser,
} from "../store.ts";
import { DATE_TIME_PATTERN, TIME_PATTERN, addDays, daysBetween, isValidDate, nowIn } from "../time.ts";

const date = z.string().refine(isValidDate, "Use a date like 2026-12-31.");
const kcal = z.number().int().min(0).max(5000);

const mealSchema = z
  .object({
    eatenAt: z
      .string()
      .regex(DATE_TIME_PATTERN, "Use a local date and time like 2026-12-31T19:30.")
      .refine((value) => isValidDate(value.slice(0, 10)), "That date does not exist."),
    name: z.string().trim().min(1, "Please say what you ate.").max(80),
    note: z.string().trim().max(300).nullable().default(null),
    kcalMin: kcal.nullable().default(null),
    kcalMax: kcal.nullable().default(null),
    source: z.enum(["manual", "photo"]).default("manual"),
  })
  .refine((meal) => (meal.kcalMin === null) === (meal.kcalMax === null), {
    message: "Send both kcalMin and kcalMax, or neither.",
    path: ["kcalMin"],
  })
  .refine((meal) => meal.kcalMin === null || meal.kcalMax === null || meal.kcalMin <= meal.kcalMax, {
    message: "kcalMin cannot be more than kcalMax.",
    path: ["kcalMin"],
  });

const rangeSchema = z.object({ from: date.optional(), to: date.optional() });

const keptMealSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    time: z.string().regex(TIME_PATTERN, "Use a 24-hour time like 19:30."),
    durationMin: z.number().int().min(15).max(240).default(60),
    dayOfWeek: z.number().int().min(0).max(6).nullable().default(null),
    date: date.nullable().default(null),
  })
  .refine((meal) => (meal.dayOfWeek === null) !== (meal.date === null), {
    message: "Give either dayOfWeek (for a weekly meal) or date (for a one-off), not both.",
    path: ["dayOfWeek"],
  });

const keptMealsSchema = z.object({ keptMeals: z.array(keptMealSchema).max(30) });

const planSchema = z.object({
  startDate: date.optional(),
  days: z.number().int().min(1).max(14).default(7),
  fastingHours: z.union(FASTING_HOURS.map((hours) => z.literal(hours))).optional(),
  /** Set false to skip the ILMU-written introduction and get the plan back faster. */
  coachNote: z.boolean().default(true),
});

/** Use logged habits to anchor the plan only once there is enough of them to mean something. */
const MIN_DAYS_FOR_HABITS = 3;
const MAX_RANGE_DAYS = 62;

export function registerEatingRoutes(app: Hono, deps: Deps): void {
  // ------------------------------------------------------------ meal calendar

  app.post("/api/users/:userId/meals", async (c) => {
    const user = requireUser(deps, c);
    const meal = parseInput(mealSchema, await readJson(c));
    return c.json(addMeal(deps.db, user.id, meal), 201);
  });

  /** Meals between two dates (default: the last 7 days), with a summary of the eating pattern. */
  app.get("/api/users/:userId/meals", (c) => {
    const user = requireUser(deps, c);
    const query = parseInput(rangeSchema, c.req.query());
    const to = query.to ?? nowIn(deps.config.timeZone).date;
    const from = query.from ?? addDays(to, -6);
    const span = daysBetween(from, to);
    if (span < 0) throw new AppError(400, "invalid_input", "from: The start date must not be after the end date.");
    if (span > MAX_RANGE_DAYS) throw new AppError(400, "invalid_input", `Ask for at most ${MAX_RANGE_DAYS} days at a time.`);
    const meals = listMeals(deps.db, user.id, from, to);
    return c.json({ from, to, meals, habits: summariseHabits(meals.map((meal) => meal.eatenAt)) });
  });

  app.delete("/api/users/:userId/meals/:mealId", (c) => {
    const user = requireUser(deps, c);
    if (!deleteMeal(deps.db, user.id, c.req.param("mealId"))) throw notFound("Meal");
    return c.body(null, 204);
  });

  // ------------------------------------------------------------ meals to keep

  app.get("/api/users/:userId/kept-meals", (c) => {
    const user = requireUser(deps, c);
    return c.json({ keptMeals: listKeptMeals(deps.db, user.id) });
  });

  /** Replace the whole list of meals the user wants to keep. */
  app.put("/api/users/:userId/kept-meals", async (c) => {
    const user = requireUser(deps, c);
    const { keptMeals } = parseInput(keptMealsSchema, await readJson(c));
    return c.json({ keptMeals: replaceKeptMeals(deps.db, user.id, keptMeals) });
  });

  // ------------------------------------------------------------ fasting routine

  /** Build a fasting routine around the kept meals and the user's logged eating pattern. */
  app.post("/api/users/:userId/plan", async (c) => {
    let user = requireUser(deps, c);
    const input = parseInput(planSchema, await readJson(c));
    const profile = profileView(user);
    if (!profile.fasting) {
      throw new AppError(409, "profile_incomplete", "Enter your height, weight, age and gender first.");
    }
    if (!profile.fasting.eligible) {
      throw new AppError(422, "fasting_not_recommended", profile.fasting.reason);
    }
    if (input.fastingHours && input.fastingHours !== user.fastingHours) {
      user = { ...user, fastingHours: input.fastingHours };
      updateUser(deps.db, user);
    }

    const today = nowIn(deps.config.timeZone).date;
    const startDate = input.startDate ?? today;
    const logged = listMeals(deps.db, user.id, addDays(today, -13), today);
    const habits = summariseHabits(logged.map((meal) => meal.eatenAt));
    const plan = buildPlan({
      startDate,
      days: input.days,
      fastingHours: user.fastingHours,
      keptMeals: listKeptMeals(deps.db, user.id),
      usualLastMealMinutes: habits.daysLogged >= MIN_DAYS_FOR_HABITS ? habits.usualLastMealMinutes : null,
    });

    // The routine itself never depends on the AI: if ILMU is unavailable the plan still saves.
    let coachNote: string | null = null;
    if (input.coachNote) {
      try {
        const context = { ...coachContext(deps, user), plan, moment: planMoment(plan, nowIn(deps.config.timeZone)) };
        coachNote = (await deps.ai.write({ system: coachSystemPrompt(context), prompt: COACH_NOTE_REQUEST })) || null;
      } catch (error) {
        console.warn("Could not get a coach note from ILMU:", error instanceof Error ? error.message : error);
      }
    }

    const stored = savePlan(deps.db, user.id, plan, coachNote);
    return c.json(planView(deps, stored, habits), 201);
  });

  /** The latest routine, plus whether the user should be eating or fasting right now. */
  app.get("/api/users/:userId/plan", (c) => {
    const user = requireUser(deps, c);
    const stored = latestPlan(deps.db, user.id);
    if (!stored) throw notFound("Fasting routine");
    return c.json(planView(deps, stored, null));
  });
}

function planView(
  deps: Deps,
  stored: NonNullable<ReturnType<typeof latestPlan>>,
  habits: ReturnType<typeof summariseHabits> | null,
) {
  return {
    id: stored.id,
    createdAt: stored.createdAt,
    plan: stored.plan,
    coachNote: stored.coachNote,
    now: planMoment(stored.plan, nowIn(deps.config.timeZone)),
    ...(habits ? { habits } : {}),
  };
}
