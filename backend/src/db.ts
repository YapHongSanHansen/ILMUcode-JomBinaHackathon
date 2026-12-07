import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  eat_healthy INTEGER NOT NULL DEFAULT 0,
  malaysian_food INTEGER NOT NULL DEFAULT 0,
  height_cm REAL,
  weight_kg REAL,
  age INTEGER,
  gender TEXT,
  target_weight_kg REAL,
  fasting_hours INTEGER NOT NULL DEFAULT 14,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  eaten_at TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT,
  kcal_min INTEGER,
  kcal_max INTEGER,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS meals_user_time ON meals(user_id, eaten_at);

CREATE TABLE IF NOT EXISTS kept_meals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  time TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  day_of_week INTEGER,
  date TEXT
);
CREATE INDEX IF NOT EXISTS kept_meals_user ON kept_meals(user_id);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_json TEXT NOT NULL,
  coach_note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS plans_user ON plans(user_id, created_at);

CREATE TABLE IF NOT EXISTS waist_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  measured_on TEXT NOT NULL,
  waist_cm REAL NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, measured_on)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_messages_user ON chat_messages(user_id, id);

CREATE TABLE IF NOT EXISTS calorie_estimates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  plate_diameter_cm REAL,
  inspection_json TEXT NOT NULL,
  portion_answer TEXT,
  result_json TEXT,
  created_at TEXT NOT NULL
);
`;

/** Open (and create if needed) the SQLite database. Pass ":memory:" for tests. */
export function openDb(dbPath: string): Db {
  if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbPath !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  return db;
}
