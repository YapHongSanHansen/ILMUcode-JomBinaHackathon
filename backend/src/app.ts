import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { AppError } from "./errors.ts";
import type { Deps } from "./http.ts";
import { ilmuError } from "./ilmu.ts";
import { registerAiRoutes } from "./routes/ai.ts";
import { registerEatingRoutes } from "./routes/eating.ts";
import { registerProfileRoutes } from "./routes/profile.ts";

/** Large enough for a phone photo or a short voice recording. */
const MAX_BODY_BYTES = 12 * 1024 * 1024;

export function createApp(deps: Deps): Hono {
  const app = new Hono();

  app.use("/api/*", cors({ origin: deps.config.corsOrigins }));
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) =>
        c.json({ error: { code: "too_large", message: "That file is too large. The limit is 12 MB." } }, 413),
    }),
  );

  app.get("/api/health", (c) => c.json({ ok: true }));
  registerProfileRoutes(app, deps);
  registerEatingRoutes(app, deps);
  registerAiRoutes(app, deps);

  app.notFound((c) => c.json({ error: { code: "not_found", message: "No such endpoint." } }, 404));

  app.onError((error, c) => {
    const known = error instanceof AppError ? error : ilmuError(error);
    if (known) {
      return c.json({ error: { code: known.code, message: known.message, details: known.details } }, known.status);
    }
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.json({ error: { code: "internal", message: "Something went wrong on the server." } }, 500);
  });

  return app;
}
