import assert from "node:assert/strict";
import { describe, test } from "node:test";
import sharp from "sharp";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { openDb } from "../src/db.ts";
import { parsePlateBox } from "../src/domain/framing.ts";
import type { Ai, PhotoInspection } from "../src/ilmu.ts";
import { addDays, dayOfWeek, nowIn } from "../src/time.ts";

const inspectionOf = (box: number[]): PhotoInspection => ({
  foodVisible: true,
  dishName: "Nasi lemak with fried chicken",
  plateBox: parsePlateBox(box),
  blurry: false,
  items: [
    { name: "Coconut rice", portion: "1 mound", shareOfPlatePercent: 40 },
    { name: "Fried chicken", portion: "1 piece", shareOfPlatePercent: 30 },
  ],
  portionQuestion: "How many scoops of rice?",
});

/** A stand-in for ILMU that records what it was asked. */
function fakeAi(inspection: PhotoInspection = inspectionOf([80, 80, 920, 920])) {
  const calls = { inspect: 0, estimate: [] as unknown[], chat: [] as { system: string; messages: unknown[] }[], write: 0 };
  const ai: Ai = {
    async inspectPhoto() {
      calls.inspect++;
      return inspection;
    },
    async estimateCalories(_inspection, scale) {
      calls.estimate.push(scale);
      return {
        items: [
          { name: "Coconut rice", portion: "1.5 cups", kcalMin: 304, kcalMax: 421 },
          { name: "Fried chicken", portion: "1 thigh", kcalMin: 250, kcalMax: 352 },
        ],
        assumptions: "Depends mostly on how much coconut milk is in the rice.",
      };
    },
    async *chat(input) {
      calls.chat.push(input);
      yield "Boleh! ";
      yield "Eat from 10:00.";
    },
    async write() {
      calls.write++;
      return "Your usual window is 10:00 to 20:00.";
    },
    async transcribe() {
      return "i had nasi lemak this morning";
    },
  };
  return { ai, calls };
}

function setup(inspection?: PhotoInspection) {
  const { ai, calls } = fakeAi(inspection);
  const config = loadConfig();
  const app = createApp({ db: openDb(":memory:"), ai, config });
  const today = nowIn(config.timeZone).date;
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await app.request(path, {
      method,
      ...(body instanceof FormData
        ? { body }
        : body !== undefined
          ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } }
          : {}),
    });
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("application/json");
    return { status: response.status, body: (isJson ? JSON.parse(text) : text) as any };
  };
  const newUser = async (fields: Record<string, unknown> = {}) => {
    const created = await send("POST", "/api/users", {
      name: "Hansen",
      heightCm: 175,
      weightKg: 80,
      age: 30,
      gender: "male",
      ...fields,
    });
    assert.equal(created.status, 201);
    return created.body.user.id as string;
  };
  return { send, newUser, calls, today };
}

/** A grid of random colour blocks: crisp edges like a real photo, which blurring then removes. */
async function testPhoto(kind: "sharp" | "blurry" | "dark"): Promise<File> {
  const cells = 40;
  const size = 640;
  const pixels = Buffer.alloc(cells * cells * 3);
  for (let index = 0; index < pixels.length; index++) {
    pixels[index] = kind === "dark" ? Math.floor(Math.random() * 40) : 40 + Math.floor(Math.random() * 200);
  }
  const blocks = await sharp(pixels, { raw: { width: cells, height: cells, channels: 3 } })
    .resize(size, size, { kernel: "nearest" })
    .png()
    .toBuffer();
  const image = kind === "blurry" ? sharp(blocks).blur(4) : sharp(blocks);
  return new File([new Uint8Array(await image.jpeg({ quality: 90 }).toBuffer())], "plate.jpg", { type: "image/jpeg" });
}

const photoForm = async (kind: "sharp" | "blurry" | "dark", fields: Record<string, string> = {}) => {
  const form = new FormData();
  form.append("photo", await testPhoto(kind));
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
};

describe("onboarding and profile", () => {
  test("a user can be created with just a name, then completed step by step", async () => {
    const { send } = setup();
    const created = await send("POST", "/api/users", { name: "  Aina ", eatHealthy: true, malaysianFood: true });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.name, "Aina");
    assert.equal(created.body.user.beingHealthy, true);
    assert.equal(created.body.user.profileComplete, false);
    assert.equal(created.body.estimates, null);
    assert.match(created.body.foodSuggestion.dish, /Nasi campur/);

    const id = created.body.user.id;
    const step2 = await send("PATCH", `/api/users/${id}`, { heightCm: 158, weightKg: 72, age: 40, gender: "female" });
    assert.equal(step2.body.user.profileComplete, true);
    assert.equal(step2.body.user.eatHealthy, true);
    assert.equal(step2.body.estimates.bmiCategory, "obese");
    assert.equal(step2.body.estimates.abdominalObesityLikely, true);
    assert.deepEqual(step2.body.fasting, { eligible: true });

    const step3 = await send("PATCH", `/api/users/${id}`, { targetWeightKg: 60 });
    assert.equal(step3.body.target.changeKg, 12);
    assert.equal((await send("GET", `/api/users/${id}`)).body.user.targetWeightKg, 60);
  });

  test("the food suggestion only appears when both food goals are ticked", async () => {
    const { send } = setup();
    const created = await send("POST", "/api/users", { name: "Wei", malaysianFood: true });
    assert.equal(created.body.foodSuggestion, null);
  });

  test("rejects bad input with a message naming the field", async () => {
    const { send } = setup();
    const response = await send("POST", "/api/users", { name: "Wei", heightCm: 17 });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "invalid_input");
    assert.equal(response.body.error.details[0].field, "heightCm");
    assert.equal((await send("POST", "/api/users", { name: "" })).status, 400);
    assert.equal((await send("GET", "/api/users/nope")).status, 404);
    assert.equal((await send("GET", "/api/nothing")).status, 404);
  });
});

describe("meal calendar and fasting routine", () => {
  test("logs meals, lists them by date range and summarises the pattern", async () => {
    const { send, newUser, today } = setup();
    const id = await newUser();
    for (const [offset, time, name] of [
      [-2, "08:30", "Nasi lemak"],
      [-2, "21:00", "Char kuey teow"],
      [-1, "10:00", "Roti canai"],
      [-1, "20:30", "Mixed rice"],
      [0, "09:00", "Kaya toast"],
    ] as const) {
      const added = await send("POST", `/api/users/${id}/meals`, { eatenAt: `${addDays(today, offset)}T${time}`, name });
      assert.equal(added.status, 201);
    }
    const listed = await send("GET", `/api/users/${id}/meals`);
    assert.equal(listed.body.meals.length, 5);
    assert.equal(listed.body.meals[0].name, "Nasi lemak");
    assert.equal(listed.body.habits.daysLogged, 3);

    const oneDay = await send("GET", `/api/users/${id}/meals?from=${addDays(today, -1)}&to=${addDays(today, -1)}`);
    assert.deepEqual(oneDay.body.meals.map((meal: any) => meal.name), ["Roti canai", "Mixed rice"]);

    const removed = await send("DELETE", `/api/users/${id}/meals/${listed.body.meals[0].id}`);
    assert.equal(removed.status, 204);
    assert.equal((await send("GET", `/api/users/${id}/meals`)).body.meals.length, 4);
    assert.equal((await send("POST", `/api/users/${id}/meals`, { eatenAt: "yesterday", name: "x" })).status, 400);
  });

  test("builds a routine around the meals the user wants to keep", async () => {
    const { send, newUser, calls, today } = setup();
    const id = await newUser();
    const tomorrow = addDays(today, 1);
    const kept = await send("PUT", `/api/users/${id}/kept-meals`, {
      keptMeals: [{ label: "Supper with friends", time: "23:00", dayOfWeek: dayOfWeek(tomorrow) }],
    });
    assert.equal(kept.status, 200);
    assert.equal(kept.body.keptMeals[0].durationMin, 60);

    const created = await send("POST", `/api/users/${id}/plan`, {});
    assert.equal(created.status, 201);
    const { plan } = created.body;
    assert.equal(plan.days.length, 7);
    assert.equal(plan.days[0].date, today);
    assert.equal(`${plan.days[1].eatStart}-${plan.days[1].eatEnd}`, "14:00-00:00");
    assert.deepEqual(plan.days[1].keptMeals, [{ label: "Supper with friends", time: "23:00" }]);
    assert.equal(created.body.coachNote, "Your usual window is 10:00 to 20:00.");
    assert.equal(calls.write, 1);
    assert.ok(["eating", "fasting"].includes(created.body.now.state));

    const fetched = await send("GET", `/api/users/${id}/plan`);
    assert.equal(fetched.body.id, created.body.id);

    // Choosing 16:8 is remembered on the profile.
    const stricter = await send("POST", `/api/users/${id}/plan`, { fastingHours: 16, coachNote: false });
    assert.deepEqual(stricter.body.plan.defaultWindow, { start: "12:00", end: "20:00" });
    assert.equal(stricter.body.coachNote, null);
    assert.equal(calls.write, 1);
    assert.equal((await send("GET", `/api/users/${id}`)).body.user.fastingHours, 16);
  });

  test("refuses a routine when the profile is incomplete or fasting is not advised", async () => {
    const { send, newUser } = setup();
    const noBody = (await send("POST", "/api/users", { name: "Aina" })).body.user.id;
    const incomplete = await send("POST", `/api/users/${noBody}/plan`, {});
    assert.equal(incomplete.status, 409);
    assert.equal(incomplete.body.error.code, "profile_incomplete");

    const teen = await newUser({ age: 16 });
    const refused = await send("POST", `/api/users/${teen}/plan`, {});
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.code, "fasting_not_recommended");
    assert.equal((await send("GET", `/api/users/${teen}/plan`)).status, 404);
  });

  test("a kept meal needs either a weekday or a date", async () => {
    const { send, newUser } = setup();
    const id = await newUser();
    const both = await send("PUT", `/api/users/${id}/kept-meals`, {
      keptMeals: [{ label: "Dim sum", time: "09:00", dayOfWeek: 0, date: "2026-12-13" }],
    });
    assert.equal(both.status, 400);
    const neither = await send("PUT", `/api/users/${id}/kept-meals`, { keptMeals: [{ label: "Dim sum", time: "9am" }] });
    assert.equal(neither.status, 400);
  });
});

describe("waist tracking", () => {
  test("keeps one reading per day and reports the change", async () => {
    const { send, newUser, today } = setup();
    const id = await newUser();
    const empty = await send("GET", `/api/users/${id}/waist`);
    assert.deepEqual(empty.body.logs, []);
    assert.equal(empty.body.estimatedWaistCm, 83);

    await send("POST", `/api/users/${id}/waist`, { waistCm: 92, measuredOn: addDays(today, -14) });
    await send("POST", `/api/users/${id}/waist`, { waistCm: 91, measuredOn: today });
    const corrected = await send("POST", `/api/users/${id}/waist`, { waistCm: 90.5 });
    assert.equal(corrected.status, 201);
    assert.equal(corrected.body.logs.length, 2);
    assert.equal(corrected.body.startCm, 92);
    assert.equal(corrected.body.latestCm, 90.5);
    assert.equal(corrected.body.changeCm, -1.5);

    const future = await send("POST", `/api/users/${id}/waist`, { waistCm: 90, measuredOn: addDays(today, 1) });
    assert.equal(future.status, 400);
  });
});

describe("conversation", () => {
  test("streams ILMU's reply and remembers the conversation", async () => {
    const { send, newUser, calls } = setup();
    const id = await newUser();
    const first = await send("POST", `/api/users/${id}/chat`, { message: "When can I eat?" });
    assert.equal(first.status, 200);
    const events = (first.body as string)
      .trim()
      .split("\n\n")
      .map((block) => {
        const lines = block.split("\n");
        return {
          event: lines.find((line) => line.startsWith("event: "))?.slice(7),
          data: JSON.parse(lines.find((line) => line.startsWith("data: "))!.slice(6)),
        };
      });
    assert.deepEqual(events, [
      { event: "delta", data: { text: "Boleh! " } },
      { event: "delta", data: { text: "Eat from 10:00." } },
      { event: "done", data: { reply: "Boleh! Eat from 10:00." } },
    ]);
    // ILMU is told who it is talking to.
    assert.match(calls.chat[0]!.system, /Name: Hansen/);
    assert.match(calls.chat[0]!.system, /BMI: 26.1/);

    await send("POST", `/api/users/${id}/chat`, { message: "And tomorrow?" });
    assert.deepEqual(calls.chat[1]!.messages, [
      { role: "user", content: "When can I eat?" },
      { role: "assistant", content: "Boleh! Eat from 10:00." },
      { role: "user", content: "And tomorrow?" },
    ]);
    assert.equal((await send("GET", `/api/users/${id}/chat`)).body.messages.length, 4);
    assert.equal((await send("DELETE", `/api/users/${id}/chat`)).status, 204);
    assert.equal((await send("GET", `/api/users/${id}/chat`)).body.messages.length, 0);
    assert.equal((await send("POST", `/api/users/${id}/chat`, { message: "  " })).status, 400);
  });

  test("turns a voice recording into text", async () => {
    const { send, newUser } = setup();
    const id = await newUser();
    const form = new FormData();
    form.append("audio", new File([new Uint8Array([1, 2, 3])], "speech.webm", { type: "audio/webm" }));
    const response = await send("POST", `/api/users/${id}/transcribe`, form);
    assert.deepEqual(response.body, { text: "i had nasi lemak this morning" });
    assert.equal((await send("POST", `/api/users/${id}/transcribe`, new FormData())).status, 400);
  });
});

describe("calorie camera", () => {
  test("with the plate diameter, returns a calorie range", async () => {
    const { send, newUser, calls } = setup();
    const id = await newUser();
    const response = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("sharp", { plateDiameterCm: "26" }));
    assert.equal(response.status, 200);
    assert.equal(response.body.status, "estimated");
    assert.deepEqual(response.body.totalKcal, { min: 550, max: 780 });
    assert.equal(response.body.items.length, 2);
    assert.deepEqual(calls.estimate, [{ kind: "plate_diameter", diameterCm: 26 }]);
  });

  test("without the diameter, asks one portion question first", async () => {
    const { send, newUser, calls } = setup();
    const id = await newUser();
    const asked = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("sharp"));
    assert.equal(asked.body.status, "need_portion");
    assert.equal(asked.body.question, "How many scoops of rice?");
    assert.equal(calls.estimate.length, 0);

    const path = `/api/users/${id}/calories/estimates/${asked.body.estimateId}/portion`;
    const answered = await send("POST", path, { answer: "2" });
    assert.equal(answered.body.status, "estimated");
    assert.deepEqual(answered.body.totalKcal, { min: 550, max: 780 });
    assert.deepEqual(calls.estimate, [{ kind: "portion_answer", question: "How many scoops of rice?", answer: "2" }]);
    // The question can only be answered once.
    assert.equal((await send("POST", path, { answer: "2" })).status, 404);
  });

  test("a blurry or dark photo is sent back before any AI call", async () => {
    const { send, newUser, calls } = setup();
    const id = await newUser();
    const blurry = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("blurry", { plateDiameterCm: "26" }));
    assert.equal(blurry.body.status, "retake");
    assert.deepEqual(blurry.body.issues.map((issue: any) => issue.code), ["blurry"]);
    const dark = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("dark"));
    assert.ok(dark.body.issues.some((issue: any) => issue.code === "too_dark"));
    const tilted = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("sharp", { tiltDegrees: "35" }));
    assert.deepEqual(tilted.body.issues.map((issue: any) => issue.code), ["not_from_above"]);
    assert.equal(calls.inspect, 0);
  });

  test("a cut-off plate is sent back with the exact fix", async () => {
    const { send, newUser, calls } = setup(inspectionOf([0, 80, 900, 920]));
    const id = await newUser();
    const response = await send("POST", `/api/users/${id}/calories/estimate`, await photoForm("sharp", { plateDiameterCm: "26" }));
    assert.equal(response.body.status, "retake");
    assert.deepEqual(response.body.issues, [
      {
        code: "cut_off",
        edges: ["left"],
        message:
          "The left edge of the plate is cut off. Move the phone left a little, or hold it higher, until the entire plate sits inside the circle.",
      },
    ]);
    assert.equal(calls.estimate.length, 0);
  });

  test("rejects a missing or unreadable photo", async () => {
    const { send, newUser } = setup();
    const id = await newUser();
    assert.equal((await send("POST", `/api/users/${id}/calories/estimate`, new FormData())).status, 400);
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([1, 2, 3, 4])], "x.jpg", { type: "image/jpeg" }));
    const unreadable = await send("POST", `/api/users/${id}/calories/estimate`, form);
    assert.equal(unreadable.status, 400);
    assert.equal(unreadable.body.error.code, "invalid_photo");
  });
});
