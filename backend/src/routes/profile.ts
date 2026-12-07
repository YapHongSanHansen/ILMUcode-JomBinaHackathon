import type { Hono } from "hono";
import { z } from "zod";
import { FASTING_HOURS } from "../domain/fasting.ts";
import { AppError, parseInput } from "../errors.ts";
import { type Deps, profileView, readJson, requireUser } from "../http.ts";
import { createUser, listWaist, logWaist, updateUser } from "../store.ts";
import { isValidDate, nowIn } from "../time.ts";

const name = z.string().trim().min(1, "Please enter a name.").max(40);
const heightCm = z.number().min(100).max(250);
const weightKg = z.number().min(25).max(300);
const age = z.number().int().min(13).max(100);
const gender = z.enum(["male", "female"]);
const fastingHours = z.union(FASTING_HOURS.map((hours) => z.literal(hours)));

const createSchema = z.object({
  name,
  eatHealthy: z.boolean().default(false),
  malaysianFood: z.boolean().default(false),
  heightCm: heightCm.nullable().default(null),
  weightKg: weightKg.nullable().default(null),
  age: age.nullable().default(null),
  gender: gender.nullable().default(null),
  targetWeightKg: weightKg.nullable().default(null),
  fastingHours: fastingHours.default(14),
});

const updateSchema = z
  .object({
    name,
    eatHealthy: z.boolean(),
    malaysianFood: z.boolean(),
    heightCm: heightCm.nullable(),
    weightKg: weightKg.nullable(),
    age: age.nullable(),
    gender: gender.nullable(),
    targetWeightKg: weightKg.nullable(),
    fastingHours,
  })
  .partial();

const waistSchema = z.object({
  waistCm: z.number().min(40).max(200),
  measuredOn: z.string().refine(isValidDate, "Use a date like 2026-12-31.").optional(),
});

export function registerProfileRoutes(app: Hono, deps: Deps): void {
  /** Onboarding: create the user. Body details and target weight can be sent now or patched in later. */
  app.post("/api/users", async (c) => {
    const fields = parseInput(createSchema, await readJson(c));
    return c.json(profileView(createUser(deps.db, fields)), 201);
  });

  app.get("/api/users/:userId", (c) => c.json(profileView(requireUser(deps, c))));

  app.patch("/api/users/:userId", async (c) => {
    const user = requireUser(deps, c);
    const changes = parseInput(updateSchema, await readJson(c));
    // Drop keys the client did not send, so they keep their stored values.
    const sent = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
    const updated = { ...user, ...sent };
    updateUser(deps.db, updated);
    return c.json(profileView(updated));
  });

  app.get("/api/users/:userId/waist", (c) => {
    const user = requireUser(deps, c);
    return c.json(waistView(deps, user.id, profileView(user).estimates?.estimatedWaistCm ?? null));
  });

  app.post("/api/users/:userId/waist", async (c) => {
    const user = requireUser(deps, c);
    const input = parseInput(waistSchema, await readJson(c));
    const today = nowIn(deps.config.timeZone).date;
    const measuredOn = input.measuredOn ?? today;
    if (measuredOn > today) throw new AppError(400, "invalid_input", "measuredOn: The date cannot be in the future.");
    logWaist(deps.db, user.id, { measuredOn, waistCm: input.waistCm });
    return c.json(waistView(deps, user.id, profileView(user).estimates?.estimatedWaistCm ?? null), 201);
  });
}

function waistView(deps: Deps, userId: string, estimatedWaistCm: number | null) {
  const logs = listWaist(deps.db, userId);
  const first = logs[0];
  const latest = logs.at(-1);
  return {
    logs,
    startCm: first?.waistCm ?? null,
    latestCm: latest?.waistCm ?? null,
    changeCm: first && latest ? Math.round((latest.waistCm - first.waistCm) * 10) / 10 : null,
    /** The app's starting estimate, for comparison until a real reading is logged. */
    estimatedWaistCm,
  };
}
