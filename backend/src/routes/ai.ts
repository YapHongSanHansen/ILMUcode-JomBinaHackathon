import type { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { coachSystemPrompt } from "../coach.ts";
import { type PhotoIssue, ISSUE_MESSAGES, findPhotoIssues, looksOval } from "../domain/framing.ts";
import { AppError, notFound, parseInput } from "../errors.ts";
import { type Deps, coachContext, readJson, requireUser } from "../http.ts";
import { type CalorieEstimate, type ChatTurn, type PhotoInspection, ilmuError } from "../ilmu.ts";
import { BLURRY_BELOW, DARK_BELOW, preparePhoto } from "../photo.ts";
import {
  addChatMessage,
  clearChat,
  completeEstimate,
  getPendingEstimate,
  recentChat,
  savePendingEstimate,
} from "../store.ts";

const chatSchema = z.object({ message: z.string().trim().min(1, "Please type a message.").max(2000) });

/** Multipart fields arrive as strings; an empty or missing field means "not given". */
const optionalNumber = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === undefined || value === null || value === "" ? undefined : Number(value)),
    z.number().min(min).max(max).optional(),
  );

const estimateFieldsSchema = z.object({
  /** Leave out when the user taps "I don't know". */
  plateDiameterCm: optionalNumber(10, 50),
  /** How far the phone was from flat when the photo was taken, if the device reports it. */
  tiltDegrees: optionalNumber(0, 180),
});

const portionSchema = z.object({ answer: z.string().trim().min(1, "Please answer the question.").max(60) });

/** How much earlier conversation ILMU is shown on each turn. */
const CHAT_HISTORY_TURNS = 30;
const FALLBACK_PORTION_QUESTION = "How big was the portion: small, medium or large?";
const OVAL_WARNING =
  "The plate looks oval in this photo. If it is a round plate, retake the photo from directly above for a closer estimate.";

export function registerAiRoutes(app: Hono, deps: Deps): void {
  // ------------------------------------------------------------ conversation

  app.get("/api/users/:userId/chat", (c) => {
    const user = requireUser(deps, c);
    return c.json({ messages: recentChat(deps.db, user.id, 100) });
  });

  app.delete("/api/users/:userId/chat", (c) => {
    const user = requireUser(deps, c);
    clearChat(deps.db, user.id);
    return c.body(null, 204);
  });

  /**
   * Send a message to ILMU. The reply streams back as server-sent events:
   *   delta {text}    a fragment of the reply
   *   done  {reply}   the complete reply
   *   error {code, message}
   */
  app.post("/api/users/:userId/chat", async (c) => {
    const user = requireUser(deps, c);
    const { message } = parseInput(chatSchema, await readJson(c));

    const history: ChatTurn[] = recentChat(deps.db, user.id, CHAT_HISTORY_TURNS).map(({ role, content }) => ({
      role,
      content,
    }));
    // A conversation sent to the model must open with a user turn.
    while (history[0] && history[0].role !== "user") history.shift();
    const system = coachSystemPrompt(coachContext(deps, user));
    addChatMessage(deps.db, user.id, { role: "user", content: message });

    return streamSSE(c, async (stream) => {
      let reply = "";
      let listening = true;
      stream.onAbort(() => {
        listening = false;
      });
      try {
        for await (const text of deps.ai.chat({ system, messages: [...history, { role: "user", content: message }] })) {
          if (!listening) break;
          reply += text;
          await stream.writeSSE({ event: "delta", data: JSON.stringify({ text }) });
        }
        if (!reply.trim()) throw new AppError(502, "ai_bad_answer", "ILMU did not reply. Please try again.");
        await stream.writeSSE({ event: "done", data: JSON.stringify({ reply }) });
      } catch (error) {
        const known = error instanceof AppError ? error : ilmuError(error);
        if (!known) console.error(error);
        await stream.writeSSE({
          event: "error",
          data: JSON.stringify({
            code: known?.code ?? "internal",
            message: known?.message ?? "Something went wrong. Please try again.",
          }),
        });
      } finally {
        // Keep whatever was said, even if the reply was cut short, so the history stays in order.
        if (reply.trim()) addChatMessage(deps.db, user.id, { role: "assistant", content: reply });
      }
    });
  });

  // ------------------------------------------------------------ voice input

  /** Speech to text. Send the recording as multipart field "audio"; put the text into the chat box. */
  app.post("/api/users/:userId/transcribe", async (c) => {
    requireUser(deps, c);
    const audio = (await c.req.parseBody())["audio"];
    if (!(audio instanceof File) || audio.size === 0) {
      throw new AppError(400, "missing_audio", 'Send the recording as a file in the "audio" field.');
    }
    return c.json({ text: await deps.ai.transcribe(audio, audio.name || "speech.webm") });
  });

  // ------------------------------------------------------------ calorie camera

  /**
   * Estimate calories from a guided-camera photo. Multipart fields: "photo" (required),
   * "plateDiameterCm" (omit for "I don't know"), "tiltDegrees" (optional).
   *
   * Responds with one of:
   *   { status: "retake", issues }                    the photo must be retaken; each issue says what to fix
   *   { status: "need_portion", estimateId, question } plate size unknown: ask this, then POST the answer
   *   { status: "estimated", totalKcal: {min, max} }   the calorie range
   */
  app.post("/api/users/:userId/calories/estimate", async (c) => {
    const user = requireUser(deps, c);
    const form = await c.req.parseBody();
    const photo = form["photo"];
    if (!(photo instanceof File) || photo.size === 0) {
      throw new AppError(400, "missing_photo", 'Send the photo as a file in the "photo" field.');
    }
    const fields = parseInput(estimateFieldsSchema, {
      plateDiameterCm: form["plateDiameterCm"],
      tiltDegrees: form["tiltDegrees"],
    });

    const prepared = await preparePhoto(Buffer.from(await photo.arrayBuffer()));
    const measured = {
      brightness: prepared.brightness,
      sharpness: prepared.sharpness,
      darkBelow: DARK_BELOW,
      blurryBelow: BLURRY_BELOW,
      tiltDegrees: fields.tiltDegrees ?? null,
    };

    // Problems we can measure ourselves are reported before spending an AI call.
    let issues: PhotoIssue[] = findPhotoIssues({ ...measured, inspection: null });
    if (issues.length > 0) return c.json({ status: "retake", issues });

    const inspection = await deps.ai.inspectPhoto(prepared.jpeg);
    issues = findPhotoIssues({ ...measured, inspection });
    if (issues.length === 0 && inspection.items.length === 0) {
      issues = [{ code: "no_food", message: ISSUE_MESSAGES.no_food }];
    }
    if (issues.length > 0) return c.json({ status: "retake", issues });

    // Without a tilt reading from the phone, an oval-looking plate is only worth a warning:
    // some plates really are oval.
    const warnings =
      fields.tiltDegrees === undefined && inspection.plateBox && looksOval(inspection.plateBox, prepared.width, prepared.height)
        ? [OVAL_WARNING]
        : [];

    if (fields.plateDiameterCm === undefined) {
      const question = inspection.portionQuestion || FALLBACK_PORTION_QUESTION;
      const estimateId = savePendingEstimate(deps.db, user.id, inspection, question);
      return c.json({
        status: "need_portion",
        estimateId,
        question,
        dishName: inspection.dishName,
        items: inspection.items.map((item) => item.name),
        warnings,
      });
    }

    const result = await deps.ai.estimateCalories(inspection, {
      kind: "plate_diameter",
      diameterCm: fields.plateDiameterCm,
    });
    const estimateId = completeEstimate(deps.db, user.id, {
      id: null,
      inspection,
      plateDiameterCm: fields.plateDiameterCm,
      portionAnswer: null,
      result,
    });
    return c.json(estimateView(estimateId, inspection, result, warnings));
  });

  /** Answer the portion question from a "need_portion" response to get the calorie range. */
  app.post("/api/users/:userId/calories/estimates/:estimateId/portion", async (c) => {
    const user = requireUser(deps, c);
    const { answer } = parseInput(portionSchema, await readJson(c));
    const pending = getPendingEstimate(deps.db, user.id, c.req.param("estimateId"));
    if (!pending) throw notFound("Pending estimate");

    const result = await deps.ai.estimateCalories(pending.inspection, {
      kind: "portion_answer",
      question: pending.question,
      answer,
    });
    completeEstimate(deps.db, user.id, {
      id: pending.id,
      inspection: pending.inspection,
      plateDiameterCm: null,
      portionAnswer: answer,
      result,
    });
    return c.json(estimateView(pending.id, pending.inspection, result, []));
  });
}

function estimateView(estimateId: string, inspection: PhotoInspection, result: CalorieEstimate, warnings: string[]) {
  const sum = (pick: (item: CalorieEstimate["items"][number]) => number) =>
    result.items.reduce((total, item) => total + pick(item), 0);
  return {
    status: "estimated",
    estimateId,
    dishName: inspection.dishName,
    items: result.items,
    /** Always a range, rounded outwards to the nearest 10 kcal. */
    totalKcal: {
      min: Math.floor(sum((item) => item.kcalMin) / 10) * 10,
      max: Math.ceil(sum((item) => item.kcalMax) / 10) * 10,
    },
    assumptions: result.assumptions,
    warnings,
  };
}
