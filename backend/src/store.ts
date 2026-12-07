/** All SQL lives here. Routes work with the plain objects these functions return. */

import { randomUUID } from "node:crypto";
import type { Db } from "./db.ts";
import type { Gender } from "./domain/body.ts";
import type { FastingHours, KeptMeal, Plan } from "./domain/fasting.ts";
import type { CalorieEstimate, ChatTurn, PhotoInspection } from "./ilmu.ts";

const now = () => new Date().toISOString();

// ---------------------------------------------------------------- users

export type User = {
  id: string;
  name: string;
  eatHealthy: boolean;
  malaysianFood: boolean;
  heightCm: number | null;
  weightKg: number | null;
  age: number | null;
  gender: Gender | null;
  targetWeightKg: number | null;
  fastingHours: FastingHours;
};

export type UserFields = Omit<User, "id">;

type UserRow = {
  id: string;
  name: string;
  eat_healthy: number;
  malaysian_food: number;
  height_cm: number | null;
  weight_kg: number | null;
  age: number | null;
  gender: string | null;
  target_weight_kg: number | null;
  fasting_hours: number;
};

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    eatHealthy: row.eat_healthy === 1,
    malaysianFood: row.malaysian_food === 1,
    heightCm: row.height_cm,
    weightKg: row.weight_kg,
    age: row.age,
    gender: row.gender as Gender | null,
    targetWeightKg: row.target_weight_kg,
    fastingHours: row.fasting_hours as FastingHours,
  };
}

export function getUser(db: Db, id: string): User | null {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
  return row ? toUser(row) : null;
}

export function createUser(db: Db, fields: UserFields): User {
  const id = randomUUID();
  const stamp = now();
  db.prepare(
    `INSERT INTO users (id, name, eat_healthy, malaysian_food, height_cm, weight_kg, age, gender,
       target_weight_kg, fasting_hours, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    fields.name,
    fields.eatHealthy ? 1 : 0,
    fields.malaysianFood ? 1 : 0,
    fields.heightCm,
    fields.weightKg,
    fields.age,
    fields.gender,
    fields.targetWeightKg,
    fields.fastingHours,
    stamp,
    stamp,
  );
  return { id, ...fields };
}

export function updateUser(db: Db, user: User): void {
  db.prepare(
    `UPDATE users SET name = ?, eat_healthy = ?, malaysian_food = ?, height_cm = ?, weight_kg = ?,
       age = ?, gender = ?, target_weight_kg = ?, fasting_hours = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    user.name,
    user.eatHealthy ? 1 : 0,
    user.malaysianFood ? 1 : 0,
    user.heightCm,
    user.weightKg,
    user.age,
    user.gender,
    user.targetWeightKg,
    user.fastingHours,
    now(),
    user.id,
  );
}

// ---------------------------------------------------------------- meals

export type Meal = {
  id: string;
  /** Local "YYYY-MM-DDTHH:MM". */
  eatenAt: string;
  name: string;
  note: string | null;
  kcalMin: number | null;
  kcalMax: number | null;
  source: "manual" | "photo";
};

type MealRow = {
  id: string;
  eaten_at: string;
  name: string;
  note: string | null;
  kcal_min: number | null;
  kcal_max: number | null;
  source: string;
};

const toMeal = (row: MealRow): Meal => ({
  id: row.id,
  eatenAt: row.eaten_at,
  name: row.name,
  note: row.note,
  kcalMin: row.kcal_min,
  kcalMax: row.kcal_max,
  source: row.source as Meal["source"],
});

export function addMeal(db: Db, userId: string, meal: Omit<Meal, "id">): Meal {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO meals (id, user_id, eaten_at, name, note, kcal_min, kcal_max, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, meal.eatenAt, meal.name, meal.note, meal.kcalMin, meal.kcalMax, meal.source, now());
  return { id, ...meal };
}

/** Meals eaten from `fromDate` to `toDate`, both inclusive, oldest first. */
export function listMeals(db: Db, userId: string, fromDate: string, toDate: string): Meal[] {
  const rows = db
    .prepare("SELECT * FROM meals WHERE user_id = ? AND eaten_at >= ? AND eaten_at <= ? ORDER BY eaten_at")
    .all(userId, `${fromDate}T00:00`, `${toDate}T23:59`) as MealRow[];
  return rows.map(toMeal);
}

export function deleteMeal(db: Db, userId: string, mealId: string): boolean {
  return db.prepare("DELETE FROM meals WHERE id = ? AND user_id = ?").run(mealId, userId).changes > 0;
}

// ---------------------------------------------------------------- kept meals

export type StoredKeptMeal = KeptMeal & { id: string };

type KeptMealRow = {
  id: string;
  label: string;
  time: string;
  duration_min: number;
  day_of_week: number | null;
  date: string | null;
};

export function listKeptMeals(db: Db, userId: string): StoredKeptMeal[] {
  const rows = db
    .prepare("SELECT * FROM kept_meals WHERE user_id = ? ORDER BY date, day_of_week, time")
    .all(userId) as KeptMealRow[];
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    time: row.time,
    durationMin: row.duration_min,
    dayOfWeek: row.day_of_week,
    date: row.date,
  }));
}

export function replaceKeptMeals(db: Db, userId: string, meals: KeptMeal[]): StoredKeptMeal[] {
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM kept_meals WHERE user_id = ?").run(userId);
    const insert = db.prepare(
      "INSERT INTO kept_meals (id, user_id, label, time, duration_min, day_of_week, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    for (const meal of meals) {
      insert.run(randomUUID(), userId, meal.label, meal.time, meal.durationMin, meal.dayOfWeek, meal.date);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return listKeptMeals(db, userId);
}

// ---------------------------------------------------------------- plans

export type StoredPlan = { id: string; plan: Plan; coachNote: string | null; createdAt: string };

export function savePlan(db: Db, userId: string, plan: Plan, coachNote: string | null): StoredPlan {
  const id = randomUUID();
  const createdAt = now();
  db.prepare("INSERT INTO plans (id, user_id, plan_json, coach_note, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    userId,
    JSON.stringify(plan),
    coachNote,
    createdAt,
  );
  return { id, plan, coachNote, createdAt };
}

export function latestPlan(db: Db, userId: string): StoredPlan | null {
  const row = db
    .prepare("SELECT * FROM plans WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .get(userId) as { id: string; plan_json: string; coach_note: string | null; created_at: string } | undefined;
  if (!row) return null;
  return { id: row.id, plan: JSON.parse(row.plan_json) as Plan, coachNote: row.coach_note, createdAt: row.created_at };
}

// ---------------------------------------------------------------- waist

export type WaistLog = { measuredOn: string; waistCm: number };

/** One reading per day: logging again on the same date replaces it. */
export function logWaist(db: Db, userId: string, log: WaistLog): void {
  db.prepare(
    `INSERT INTO waist_logs (id, user_id, measured_on, waist_cm, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, measured_on) DO UPDATE SET waist_cm = excluded.waist_cm`,
  ).run(randomUUID(), userId, log.measuredOn, log.waistCm, now());
}

export function listWaist(db: Db, userId: string): WaistLog[] {
  const rows = db
    .prepare("SELECT measured_on, waist_cm FROM waist_logs WHERE user_id = ? ORDER BY measured_on")
    .all(userId) as { measured_on: string; waist_cm: number }[];
  return rows.map((row) => ({ measuredOn: row.measured_on, waistCm: row.waist_cm }));
}

// ---------------------------------------------------------------- chat

export function addChatMessage(db: Db, userId: string, turn: ChatTurn): void {
  db.prepare("INSERT INTO chat_messages (user_id, role, content, created_at) VALUES (?, ?, ?, ?)").run(
    userId,
    turn.role,
    turn.content,
    now(),
  );
}

/** The most recent `limit` messages, oldest first. */
export function recentChat(db: Db, userId: string, limit: number): (ChatTurn & { createdAt: string })[] {
  const rows = db
    .prepare("SELECT role, content, created_at FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT ?")
    .all(userId, limit) as { role: ChatTurn["role"]; content: string; created_at: string }[];
  return rows.reverse().map((row) => ({ role: row.role, content: row.content, createdAt: row.created_at }));
}

export function clearChat(db: Db, userId: string): void {
  db.prepare("DELETE FROM chat_messages WHERE user_id = ?").run(userId);
}

// ---------------------------------------------------------------- calorie estimates

export type PendingEstimate = { id: string; inspection: PhotoInspection; question: string };

/** Save a photo inspection that is waiting for the user's answer to a portion question. */
export function savePendingEstimate(db: Db, userId: string, inspection: PhotoInspection, question: string): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO calorie_estimates (id, user_id, status, inspection_json, created_at) VALUES (?, ?, 'need_portion', ?, ?)`,
  ).run(id, userId, JSON.stringify({ inspection, question }), now());
  return id;
}

export function getPendingEstimate(db: Db, userId: string, id: string): PendingEstimate | null {
  const row = db
    .prepare("SELECT inspection_json FROM calorie_estimates WHERE id = ? AND user_id = ? AND status = 'need_portion'")
    .get(id, userId) as { inspection_json: string } | undefined;
  if (!row) return null;
  const saved = JSON.parse(row.inspection_json) as { inspection: PhotoInspection; question: string };
  return { id, ...saved };
}

export function completeEstimate(
  db: Db,
  userId: string,
  estimate: {
    id: string | null;
    inspection: PhotoInspection;
    plateDiameterCm: number | null;
    portionAnswer: string | null;
    result: CalorieEstimate;
  },
): string {
  const result = JSON.stringify(estimate.result);
  if (estimate.id) {
    db.prepare(
      "UPDATE calorie_estimates SET status = 'estimated', portion_answer = ?, result_json = ? WHERE id = ? AND user_id = ?",
    ).run(estimate.portionAnswer, result, estimate.id, userId);
    return estimate.id;
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO calorie_estimates (id, user_id, status, plate_diameter_cm, inspection_json, result_json, created_at)
     VALUES (?, ?, 'estimated', ?, ?, ?, ?)`,
  ).run(id, userId, estimate.plateDiameterCm, JSON.stringify({ inspection: estimate.inspection }), result, now());
  return id;
}
