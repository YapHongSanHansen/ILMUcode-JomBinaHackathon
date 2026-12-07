import type { z } from "zod";

/** An error that is safe to show to the client as-is. */
export class AppError extends Error {
  readonly status: 400 | 404 | 409 | 413 | 422 | 429 | 502 | 503;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: AppError["status"], code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(what: string): AppError {
  return new AppError(404, "not_found", `${what} not found.`);
}

/** Validate untrusted input, turning schema failures into a 400 the client can act on. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));
  const first = details[0];
  const summary = first ? `${first.field ? `${first.field}: ` : ""}${first.message}` : "Invalid input.";
  throw new AppError(400, "invalid_input", summary, details);
}
