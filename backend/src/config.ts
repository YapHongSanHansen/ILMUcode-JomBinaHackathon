import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Load backend/.env when present. Real environment variables win over the file.
try {
  process.loadEnvFile(path.join(backendRoot, ".env"));
} catch {
  // No .env file: rely on the process environment (e.g. in production).
}

function env(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig() {
  const baseUrl = env("ANTHROPIC_BASE_URL", "https://api.ilmu.ai/anthropic");
  return {
    port: Number(env("PORT", "8787")),
    corsOrigins: env("CORS_ORIGINS", "http://localhost:5173")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    dbPath: env("DB_PATH", path.join(backendRoot, "data", "app.db")),
    /** All "today" and "now" calculations use this zone. Malaysia has no DST. */
    timeZone: env("APP_TIME_ZONE", "Asia/Kuala_Lumpur"),
    ilmu: {
      apiKey: process.env.ANTHROPIC_API_KEY?.trim() ?? "",
      /** ILMU's Anthropic-compatible endpoint: chat, structured output, vision. */
      baseUrl,
      /** ILMU's OpenAI-style endpoint, used only for speech-to-text. */
      audioBaseUrl: env("ILMU_AUDIO_BASE_URL", new URL("/v1", baseUrl).toString()),
      model: env("ILMU_MODEL", "ilmu-glm-5.3"),
      visionModel: env("ILMU_VISION_MODEL", "ilmu-vision-v1.3"),
      speechModel: env("ILMU_SPEECH_MODEL", "ilmu-asr-v4.2"),
    },
  };
}
