/**
 * Everything that talks to ILMU lives here.
 *
 * Chat, structured answers and vision go through ILMU's Anthropic-compatible endpoint with
 * the official Anthropic SDK. Speech-to-text has no equivalent on that endpoint, so it uses
 * ILMU's audio endpoint directly.
 */

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Config } from "./config.ts";
import { type PlateBox, parsePlateBox } from "./domain/framing.ts";
import { AppError } from "./errors.ts";

export type PhotoInspection = {
  foodVisible: boolean;
  dishName: string;
  /** Where the plate is in the photo. Null when the model could not locate one. */
  plateBox: PlateBox | null;
  blurry: boolean;
  items: { name: string; portion: string; shareOfPlatePercent: number }[];
  /** One quick question that pins down the portion when the plate size is unknown. */
  portionQuestion: string;
};

export type CalorieEstimate = {
  items: { name: string; portion: string; kcalMin: number; kcalMax: number }[];
  assumptions: string;
};

export type Scale =
  | { kind: "plate_diameter"; diameterCm: number }
  | { kind: "portion_answer"; question: string; answer: string };

export type ChatTurn = { role: "user" | "assistant"; content: string };

export interface Ai {
  inspectPhoto(jpeg: Buffer): Promise<PhotoInspection>;
  estimateCalories(inspection: PhotoInspection, scale: Scale): Promise<CalorieEstimate>;
  /** Streams the reply as text fragments. */
  chat(input: { system: string; messages: ChatTurn[] }): AsyncIterable<string>;
  write(input: { system: string; prompt: string }): Promise<string>;
  transcribe(audio: Blob, filename: string): Promise<string>;
}

const MAX_TOKENS = 16_000;
const CHAT_MAX_TOKENS = 32_000;

const inspectionTool: Anthropic.Tool = {
  name: "report_plate_photo",
  description: "Report what is visible in a photo of a plate of food and how well it was framed.",
  input_schema: {
    type: "object",
    properties: {
      food_visible: { type: "boolean", description: "True if the photo shows food or drink." },
      dish_name: {
        type: "string",
        description: "Short name for the whole meal, e.g. 'Nasi lemak with fried chicken'. Empty if no food.",
      },
      plate_box: {
        type: "array",
        items: { type: "number" },
        description:
          "Bounding box of the visible part of the plate, bowl, tray, packet or banana leaf that holds the food, as [x_min, y_min, x_max, y_max] on a 1000 x 1000 grid laid over the photo (0,0 is the top-left corner, 1000,1000 the bottom-right). Use the outer rim, not just the food. Empty array if there is no such container.",
      },
      blurry: { type: "boolean", description: "True if the food is out of focus or motion-blurred." },
      items: {
        type: "array",
        description: "Every distinct food or drink item on the plate, including sauces and fried sides.",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            portion: {
              type: "string",
              description: "What you can see, in countable or everyday terms, e.g. '1 scoop', '2 skewers', 'half an egg'.",
            },
            share_of_plate_percent: {
              type: "number",
              description: "Rough share of the plate's area this item covers, 0 to 100.",
            },
          },
          required: ["name", "portion", "share_of_plate_percent"],
        },
      },
      portion_question: {
        type: "string",
        description:
          "One short question, answerable with a number or a couple of words, that would best pin down the portion of the item contributing the most calories, which is usually the rice or noodles. For example: 'How many scoops of rice?'",
      },
    },
    required: [
      "food_visible",
      "dish_name",
      "plate_box",
      "blurry",
      "items",
      "portion_question",
    ],
  },
};

const inspectionSchema = z.object({
  food_visible: z.boolean(),
  dish_name: z.string().default(""),
  plate_box: z.array(z.coerce.number()).default([]),
  blurry: z.boolean(),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        portion: z.string().default(""),
        share_of_plate_percent: z.coerce.number().min(0).max(100).default(0),
      }),
    )
    .default([]),
  portion_question: z.string().default(""),
});

const calorieTool: Anthropic.Tool = {
  name: "report_calorie_estimate",
  description: "Report an honest calorie range for each item on a plate of food.",
  input_schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            portion: { type: "string", description: "The portion you assumed, e.g. '1.5 cups (about 240 g)'." },
            kcal_min: { type: "number", description: "Low end of a realistic range for this portion." },
            kcal_max: { type: "number", description: "High end of a realistic range for this portion." },
          },
          required: ["name", "portion", "kcal_min", "kcal_max"],
        },
      },
      assumptions: {
        type: "string",
        description: "One or two plain sentences on what the range depends on most, written to the person who ate the meal.",
      },
    },
    required: ["items", "assumptions"],
  },
};

const calorieSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        portion: z.string().default(""),
        kcal_min: z.coerce.number().min(0).max(5000),
        kcal_max: z.coerce.number().min(0).max(5000),
      }),
    )
    .min(1),
  assumptions: z.string().default(""),
});

const INSPECTION_PROMPT = `Inspect this photo of a meal and call report_plate_photo.

Locate the plate (or bowl, tray, packet or banana leaf) that holds the food and give its bounding box, following its outer rim. If part of it runs off the photo, the box should reach that border. Then list every food item you can see, including rice, gravy, sambal, fried sides and drinks.`;

const CALORIE_SYSTEM = `You estimate calories for meals eaten in Malaysia: nasi lemak, nasi campur, mixed rice, roti canai, char kuey teow, mamak and kopitiam dishes, as well as home cooking and Western food.

You are given the items seen in a top-down photo of a plate, with each item's visible portion and its share of the plate's area, plus one piece of scale information: either the plate's diameter or the person's answer to a portion question.

Work out a realistic portion for each item, then give a calorie range for it. Cooking method matters: account for coconut milk in rice and gravies, deep frying, and oil in sambal and stir-fries. Make each range as wide as your real uncertainty, usually 15 to 30 percent either side, and never give a single number. Call report_calorie_estimate.`;

/** Area of a round plate in cm2, or null when the plate size is unknown. */
function plateAreaCm2(scale: Scale): number | null {
  return scale.kind === "plate_diameter" ? Math.PI * (scale.diameterCm / 2) ** 2 : null;
}

function describeItems(inspection: PhotoInspection, scale: Scale): string {
  const plateArea = plateAreaCm2(scale);
  return inspection.items
    .map((item) => {
      // Turning shares into real areas is what makes the plate diameter count.
      const area =
        plateArea === null ? "" : `, which is about ${Math.round((plateArea * item.shareOfPlatePercent) / 100)} cm2`;
      return `- ${item.name}: ${item.portion || "portion unclear"}, covering about ${item.shareOfPlatePercent}% of the plate${area}`;
    })
    .join("\n");
}

function describeScale(scale: Scale): string {
  if (scale.kind === "plate_diameter") {
    const area = Math.round(plateAreaCm2(scale) ?? 0);
    return `Scale: the plate is ${scale.diameterCm} cm across, an area of about ${area} cm2. For comparison, a typical dinner plate is 25 to 27 cm, about 490 to 570 cm2.

Size every portion from the area it covers: volume is area times depth (100 cm2 piled 1 cm deep is 100 ml), using a typical depth for that food. The same share of a smaller plate is less food, and of a larger plate more, so your portions must change with the plate size.`;
  }
  return `Scale: the plate size is unknown. The person was asked "${scale.question}" and answered "${scale.answer}".

Use that answer to size that item, then size the other items in proportion to it using their shares of the plate.`;
}

/** Turn ILMU failures into errors the client can show. Null when the error is not from ILMU. */
export function ilmuError(error: unknown): AppError | null {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AppError(503, "ai_not_configured", "ILMU rejected the server's API key. Check ANTHROPIC_API_KEY.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AppError(429, "ai_busy", "ILMU is busy right now. Please try again in a moment.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AppError(503, "ai_unreachable", "Could not reach ILMU. Please check the connection and try again.");
  }
  if (error instanceof Anthropic.APIError) {
    return new AppError(502, "ai_error", "ILMU could not complete that request. Please try again.");
  }
  return null;
}

export function createIlmu(config: Config["ilmu"]): Ai {
  if (!config.apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set. Copy backend/.env.example to backend/.env and add your ILMU key.");
  }
  const client = new Anthropic({ apiKey: config.apiKey, baseURL: config.baseUrl });

  /** Ask for an answer through a forced tool call, so it always arrives as validated JSON. */
  async function structured<T>(request: {
    model: string;
    system?: string;
    content: Anthropic.MessageParam["content"];
    tool: Anthropic.Tool;
    schema: z.ZodType<T>;
  }): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await client.messages.create({
        model: request.model,
        max_tokens: MAX_TOKENS,
        ...(request.system ? { system: request.system } : {}),
        tools: [request.tool],
        tool_choice: { type: "tool", name: request.tool.name },
        messages: [{ role: "user", content: request.content }],
      });
      const block = response.content.find(
        (candidate): candidate is Anthropic.ToolUseBlock => candidate.type === "tool_use",
      );
      const parsed = request.schema.safeParse(block?.input);
      if (parsed.success) return parsed.data;
    }
    throw new AppError(502, "ai_bad_answer", "ILMU gave an answer I could not read. Please try again.");
  }

  return {
    async inspectPhoto(jpeg) {
      const raw = await structured({
        model: config.visionModel,
        tool: inspectionTool,
        schema: inspectionSchema,
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
          { type: "text", text: INSPECTION_PROMPT },
        ],
      });
      return {
        foodVisible: raw.food_visible,
        dishName: raw.dish_name.trim(),
        plateBox: parsePlateBox(raw.plate_box),
        blurry: raw.blurry,
        items: raw.items.map((item) => ({
          name: item.name.trim(),
          portion: item.portion.trim(),
          shareOfPlatePercent: item.share_of_plate_percent,
        })),
        portionQuestion: raw.portion_question.trim(),
      };
    },

    async estimateCalories(inspection, scale) {
      const raw = await structured({
        model: config.model,
        system: CALORIE_SYSTEM,
        tool: calorieTool,
        schema: calorieSchema,
        content: `Meal: ${inspection.dishName || "unnamed"}\n\nItems seen:\n${describeItems(inspection, scale)}\n\n${describeScale(scale)}`,
      });
      return {
        items: raw.items.map((item) => ({
          name: item.name.trim(),
          portion: item.portion.trim(),
          kcalMin: Math.round(Math.min(item.kcal_min, item.kcal_max)),
          kcalMax: Math.round(Math.max(item.kcal_min, item.kcal_max)),
        })),
        assumptions: raw.assumptions.trim(),
      };
    },

    async *chat({ system, messages }) {
      const stream = client.messages.stream({
        model: config.model,
        max_tokens: CHAT_MAX_TOKENS,
        system,
        messages,
      });
      let finished = false;
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            yield event.delta.text;
          }
        }
        finished = true;
      } finally {
        // The caller stopped listening (for example the browser disconnected): stop generating.
        if (!finished) stream.abort();
      }
    },

    async write({ system, prompt }) {
      const response = await client.messages.create({
        model: config.model,
        max_tokens: MAX_TOKENS,
        system,
        messages: [{ role: "user", content: prompt }],
      });
      return response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("")
        .trim();
    },

    async transcribe(audio, filename) {
      const form = new FormData();
      form.append("model", config.speechModel);
      form.append("file", audio, filename);
      let response: Response;
      try {
        response = await fetch(`${config.audioBaseUrl}/audio/transcriptions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${config.apiKey}` },
          body: form,
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        throw new AppError(503, "ai_unreachable", "Could not reach ILMU. Please check the connection and try again.");
      }
      if (response.status === 429) {
        throw new AppError(429, "ai_busy", "ILMU is busy right now. Please try again in a moment.");
      }
      if (!response.ok) {
        throw new AppError(502, "speech_failed", "ILMU could not transcribe that recording. Please try again.");
      }
      const body = (await response.json()) as { text?: unknown };
      return typeof body.text === "string" ? body.text.trim() : "";
    },
  };
}
