/** Helpers shared by the route modules. */

import type { Context } from "hono";
import type { CoachContext } from "./coach.ts";
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import {
  type BodyEstimates,
  type BodyInput,
  type FastingEligibility,
  type TargetAssessment,
  assessTarget,
  estimateBody,
  fastingEligibility,
} from "./domain/body.ts";
import { planMoment, summariseHabits } from "./domain/fasting.ts";
import { AppError, notFound } from "./errors.ts";
import type { Ai } from "./ilmu.ts";
import { type User, getUser, latestPlan, listKeptMeals, listMeals, listWaist } from "./store.ts";
import { addDays, nowIn } from "./time.ts";

export type Deps = { db: Db; ai: Ai; config: Config };

export function requireUser(deps: Deps, c: Context): User {
  const user = getUser(deps.db, c.req.param("userId") ?? "");
  if (!user) throw notFound("User");
  return user;
}

export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError(400, "invalid_json", "The request body must be valid JSON.");
  }
}

/** The measurements the body formulas need, or null until the user has entered all four. */
export function bodyInputOf(user: User): BodyInput | null {
  if (user.heightCm === null || user.weightKg === null || user.age === null || user.gender === null) return null;
  return { heightCm: user.heightCm, weightKg: user.weightKg, age: user.age, gender: user.gender };
}

export type ProfileView = {
  user: User & { beingHealthy: true; profileComplete: boolean };
  estimates: BodyEstimates | null;
  target: TargetAssessment | null;
  fasting: FastingEligibility | null;
  foodSuggestion: { dish: string; message: string } | null;
};

/** A user together with everything derived from their details. */
export function profileView(user: User): ProfileView {
  const body = bodyInputOf(user);
  return {
    user: { ...user, beingHealthy: true, profileComplete: body !== null },
    estimates: body ? estimateBody(body) : null,
    target: body && user.targetWeightKg !== null ? assessTarget(body, user.targetWeightKg) : null,
    fasting: body ? fastingEligibility(body) : null,
    foodSuggestion:
      user.eatHealthy && user.malaysianFood
        ? {
            dish: "Nasi campur (mixed rice, 杂饭)",
            message:
              "You want to eat healthy and keep Malaysian food, so try nasi campur, also called mixed rice or 杂饭. You choose the balance yourself: two vegetables, one protein and a smaller scoop of rice.",
          }
        : null,
  };
}

/** Everything ILMU is told about a user, gathered fresh for each conversation turn. */
export function coachContext(deps: Deps, user: User): CoachContext {
  const now = nowIn(deps.config.timeZone);
  const profile = profileView(user);
  const stored = latestPlan(deps.db, user.id);
  const recentMeals = listMeals(deps.db, user.id, addDays(now.date, -6), now.date);
  return {
    user,
    estimates: profile.estimates,
    target: profile.target,
    eligibility: profile.fasting,
    keptMeals: listKeptMeals(deps.db, user.id),
    plan: stored?.plan ?? null,
    moment: stored ? planMoment(stored.plan, now) : null,
    habits: summariseHabits(recentMeals.map((meal) => meal.eatenAt)),
    recentMeals,
    waist: listWaist(deps.db, user.id),
    now,
  };
}
