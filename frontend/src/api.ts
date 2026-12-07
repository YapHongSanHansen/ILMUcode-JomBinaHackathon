/** Typed client for the Bila-Bila Makan backend. Shapes mirror backend/src. */

export type Gender = "male" | "female";
export type FastingHours = 12 | 14 | 16;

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
  beingHealthy: true;
  profileComplete: boolean;
};

export type BodyEstimates = {
  bmi: number;
  bmiCategory: "underweight" | "normal" | "overweight" | "obese";
  healthyWeightKg: { min: number; max: number };
  bodyFatPercent: number;
  estimatedWaistCm: number;
  waistToHeightRatio: number;
  waistRisk: "low" | "increased" | "high";
  abdominalObesityCutoffCm: number;
  abdominalObesityLikely: boolean;
  bodyShape: "lean" | "balanced" | "central" | "high_central";
  bodyShapeLabel: string;
};

export type TargetAssessment = {
  targetBmi: number;
  targetBmiCategory: BodyEstimates["bmiCategory"];
  changeKg: number;
  weeksAtHalfKgPerWeek: number | null;
  warning: string | null;
};

export type Profile = {
  user: User;
  estimates: BodyEstimates | null;
  target: TargetAssessment | null;
  fasting: { eligible: true } | { eligible: false; reason: string } | null;
  foodSuggestion: { dish: string; message: string } | null;
};

export type ProfileFields = Partial<Omit<User, "id" | "beingHealthy" | "profileComplete">>;

export type Meal = {
  id: string;
  eatenAt: string;
  name: string;
  note: string | null;
  kcalMin: number | null;
  kcalMax: number | null;
  source: "manual" | "photo";
};

export type Habits = {
  daysLogged: number;
  mealsLogged: number;
  averageFirstMeal: string | null;
  averageLastMeal: string | null;
  usualLastMealMinutes: number | null;
  averageEatingWindowHours: number | null;
  lateNightDays: number;
};

export type KeptMeal = {
  id?: string;
  label: string;
  time: string;
  durationMin: number;
  dayOfWeek: number | null;
  date: string | null;
};

export type PlanDay = {
  date: string;
  weekday: string;
  eatStart: string;
  eatEnd: string;
  eatEndsNextDay: boolean;
  eatingHours: number;
  eatingMinutes: number;
  fastHoursBefore: number | null;
  keptMeals: { label: string; time: string }[];
  status: "standard" | "shifted" | "extended";
  shortFast: boolean;
  notes: string[];
};

export type PlanMoment =
  | { state: "eating" | "fasting"; until: { date: string; time: string }; minutesRemaining: number }
  | { state: "outside_plan" };

export type PlanView = {
  id: string;
  createdAt: string;
  plan: {
    startDate: string;
    fastingHours: FastingHours;
    eatingHours: number;
    defaultWindow: { start: string; end: string };
    days: PlanDay[];
    summary: { averageFastHours: number | null; daysOnTarget: number; totalDays: number };
  };
  coachNote: string | null;
  now: PlanMoment;
  habits?: Habits;
};

export type WaistView = {
  logs: { measuredOn: string; waistCm: number }[];
  startCm: number | null;
  latestCm: number | null;
  changeCm: number | null;
  estimatedWaistCm: number | null;
};

export type ChatMessage = { role: "user" | "assistant"; content: string; createdAt?: string };

export type PhotoIssue = { code: string; message: string; edges?: string[] };
export type EstimateItem = { name: string; portion: string; kcalMin: number; kcalMax: number };

export type EstimateResult =
  | { status: "retake"; issues: PhotoIssue[] }
  | { status: "need_portion"; estimateId: string; question: string; dishName: string; items: string[]; warnings: string[] }
  | {
      status: "estimated";
      estimateId: string;
      dishName: string;
      items: EstimateItem[];
      totalKcal: { min: number; max: number };
      assumptions: string;
      warnings: string[];
    };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/api${path}`, {
      method,
      headers: body instanceof FormData || body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "Can't reach the server. Check your connection and try again.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data?.error;
    throw new ApiError(response.status, error?.code ?? "unknown", error?.message ?? "Something went wrong. Please try again.");
  }
  return data as T;
}

const u = (id: string) => `/users/${encodeURIComponent(id)}`;

export const api = {
  createUser: (fields: ProfileFields & { name: string }) => request<Profile>("POST", "/users", fields),
  getProfile: (id: string) => request<Profile>("GET", u(id)),
  updateProfile: (id: string, fields: ProfileFields) => request<Profile>("PATCH", u(id), fields),

  listMeals: (id: string, from?: string, to?: string) => {
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const qs = query.toString();
    return request<{ from: string; to: string; meals: Meal[]; habits: Habits }>("GET", `${u(id)}/meals${qs ? `?${qs}` : ""}`);
  },
  addMeal: (id: string, meal: Omit<Meal, "id">) => request<Meal>("POST", `${u(id)}/meals`, meal),
  deleteMeal: (id: string, mealId: string) => request<void>("DELETE", `${u(id)}/meals/${mealId}`),

  getKeptMeals: (id: string) => request<{ keptMeals: KeptMeal[] }>("GET", `${u(id)}/kept-meals`),
  putKeptMeals: (id: string, keptMeals: KeptMeal[]) =>
    request<{ keptMeals: KeptMeal[] }>("PUT", `${u(id)}/kept-meals`, {
      keptMeals: keptMeals.map(({ label, time, durationMin, dayOfWeek, date }) => ({ label, time, durationMin, dayOfWeek, date })),
    }),

  getPlan: (id: string) => request<PlanView>("GET", `${u(id)}/plan`),
  buildPlan: async (id: string, options: { fastingHours?: FastingHours; days?: number } = {}) => {
    const plan = await request<PlanView>("POST", `${u(id)}/plan`, options);
    // Lets the reminder scheduler pick up the new routine.
    window.dispatchEvent(new Event("bbm:plan"));
    return plan;
  },

  getWaist: (id: string) => request<WaistView>("GET", `${u(id)}/waist`),
  logWaist: (id: string, waistCm: number, measuredOn?: string) =>
    request<WaistView>("POST", `${u(id)}/waist`, { waistCm, measuredOn }),

  getChat: (id: string) => request<{ messages: ChatMessage[] }>("GET", `${u(id)}/chat`),
  clearChat: (id: string) => request<void>("DELETE", `${u(id)}/chat`),
  transcribe: (id: string, audio: Blob, filename: string) => {
    const form = new FormData();
    form.append("audio", audio, filename);
    return request<{ text: string }>("POST", `${u(id)}/transcribe`, form);
  },

  estimateCalories: (id: string, photo: Blob, plateDiameterCm: number | null, tiltDegrees: number | null) => {
    const form = new FormData();
    form.append("photo", photo, "plate.jpg");
    if (plateDiameterCm !== null) form.append("plateDiameterCm", String(plateDiameterCm));
    if (tiltDegrees !== null) form.append("tiltDegrees", String(Math.round(tiltDegrees)));
    return request<EstimateResult>("POST", `${u(id)}/calories/estimate`, form);
  },
  answerPortion: (id: string, estimateId: string, answer: string) =>
    request<EstimateResult>("POST", `${u(id)}/calories/estimates/${estimateId}/portion`, { answer }),

  /**
   * Send a chat message. The reply streams as server-sent events over the POST response,
   * so EventSource can't be used; this reads the stream by hand.
   */
  async chat(id: string, message: string, onDelta: (text: string) => void, signal?: AbortSignal): Promise<string> {
    let response: Response;
    try {
      response = await fetch(`${BASE}/api${u(id)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, "offline", "Can't reach the server. Check your connection and try again.");
    }
    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.error?.code ?? "unknown", data?.error?.message ?? "ILMU could not reply.");
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let reply = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value.replace(/\r\n/g, "\n");
      let split: number;
      while ((split = buffer.indexOf("\n\n")) >= 0) {
        const raw = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);
        let event = "message";
        const dataLines: string[] = [];
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
        }
        if (dataLines.length === 0) continue;
        const data = JSON.parse(dataLines.join("\n"));
        if (event === "delta") {
          reply += data.text;
          onDelta(data.text);
        } else if (event === "done") {
          reply = data.reply;
        } else if (event === "error") {
          throw new ApiError(502, data.code, data.message);
        }
      }
    }
    return reply;
  },
};
