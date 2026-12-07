/** Builds what ILMU is told about the app and the person it is talking to. */

import type { BodyEstimates, FastingEligibility, TargetAssessment } from "./domain/body.ts";
import type { HabitSummary, Plan, PlanMoment } from "./domain/fasting.ts";
import type { Meal, StoredKeptMeal, User, WaistLog } from "./store.ts";
import { WEEKDAY_NAMES, dayOfWeek } from "./time.ts";

const PERSONA = `You are ILMU, the assistant inside Bila-Bila Makan, a Malaysian app for people who want a healthier waistline without giving up the food they love.

The app's idea is simple: it does not tell people what to stop eating. It helps them plan when to eat. Each person tells the app which meals they want to keep, such as Sunday dim sum with their parents or Friday night mamak with friends, and the app builds a daily eating window and fasting period around those meals. A kept meal is never something to feel guilty about, and you never suggest cancelling one.

How to talk
- You are talking with the person directly, so address them as "you". Never describe them in the third person.
- You are chatting on a phone. Keep replies short and warm: usually two to five sentences. Use a short list only when it really helps. Write plain text: the chat shows your words exactly as typed, so no Markdown such as asterisks for bold, headings or tables.
- Reply in the language the person writes in: English, Bahasa Malaysia, Chinese, or the mix Malaysians naturally use.
- Messages may come from speech-to-text and contain misheard words. Read them generously, and ask only if the meaning is truly unclear.
- You know Malaysian food well. When someone wants healthier choices, suggest swaps and portions within food they already eat (less rice, kuah on the side, grilled instead of fried, teh o kosong instead of teh tarik) instead of telling them to switch to salad.
- When you mention calories, give a range, never a single exact number.

Using the person's data
- Everything the app knows about this person is under "About this person" below. Use it, and use their name occasionally.
- For any question about when to eat or fast, answer from their routine below. Do not invent times. If they have no routine yet, tell them to add the meals they want to keep and generate one in the app.
- Body shape, waist and body fat figures are estimates from height, weight, age and gender. Say so if you quote them, and encourage a real tape-measure reading.

Staying safe
- You are not a doctor and this is not medical advice. Anyone who is pregnant or breastfeeding, under 18, living with diabetes or another medical condition, taking regular medication, or who has a history of disordered eating should speak to a doctor before fasting. If someone tells you any of these apply, say that clearly and do not coach them to fast.
- Never suggest fasting for longer than 16 hours, skipping water, very low calorie days, or losing weight faster than about half a kilogram a week. Water, plain tea and black coffee are fine while fasting.
- If someone describes feeling faint, shaky, confused or unwell while fasting, tell them to eat and drink now, and to get medical help if it does not pass.`;

export type CoachContext = {
  user: User;
  estimates: BodyEstimates | null;
  target: TargetAssessment | null;
  eligibility: FastingEligibility | null;
  keptMeals: StoredKeptMeal[];
  plan: Plan | null;
  moment: PlanMoment | null;
  habits: HabitSummary;
  recentMeals: Meal[];
  waist: WaistLog[];
  now: { date: string; time: string };
};

function describeKeptMeal(meal: StoredKeptMeal): string {
  const when = meal.date ?? `every ${WEEKDAY_NAMES[meal.dayOfWeek ?? 0]}`;
  return `- ${meal.label}: ${when} at ${meal.time}`;
}

function describeProfile({ user, estimates, target, eligibility }: CoachContext): string[] {
  const goals = ["being healthy", user.eatHealthy && "eating healthy", user.malaysianFood && "keeping Malaysian food"]
    .filter(Boolean)
    .join(", ");
  const lines = [`Name: ${user.name}`, `Goals: ${goals}`];
  if (estimates && user.heightCm && user.weightKg && user.age && user.gender) {
    lines.push(
      `Body: ${user.gender}, ${user.age} years old, ${user.heightCm} cm, ${user.weightKg} kg`,
      `BMI: ${estimates.bmi} (${estimates.bmiCategory}, using Asian cut-offs). Healthy weight for this height: ${estimates.healthyWeightKg.min} to ${estimates.healthyWeightKg.max} kg`,
      `Estimates only: waist about ${estimates.estimatedWaistCm} cm, body fat about ${estimates.bodyFatPercent}%, shape "${estimates.bodyShapeLabel}", waist-related risk ${estimates.waistRisk}`,
    );
  } else {
    lines.push("Body details: not entered yet");
  }
  if (target && user.targetWeightKg) {
    lines.push(
      `Target weight: ${user.targetWeightKg} kg (${target.changeKg > 0 ? `${target.changeKg} kg to lose` : "no weight to lose"})${target.warning ? `. Warning: ${target.warning}` : ""}`,
    );
  }
  if (eligibility && !eligibility.eligible) {
    lines.push(`Fasting is NOT offered to this person: ${eligibility.reason}`);
  }
  return lines;
}

function describeRoutine({ plan, moment, user }: CoachContext): string[] {
  if (!plan) return ["No fasting routine has been generated yet."];
  const lines = [
    `Target: ${plan.fastingHours} hours fasting, ${plan.eatingHours} hours eating (chosen fasting length: ${user.fastingHours} hours)`,
    ...plan.days.map(
      (day) =>
        `- ${day.weekday} ${day.date}: eat ${day.eatStart} to ${day.eatEnd}${day.eatEndsNextDay ? " (past midnight)" : ""}. ${day.notes.join(" ")}`,
    ),
  ];
  if (moment?.state === "eating") {
    lines.push(`Right now: inside the eating window, which closes at ${moment.until.time} on ${moment.until.date}.`);
  } else if (moment?.state === "fasting") {
    lines.push(`Right now: fasting. The next eating window opens at ${moment.until.time} on ${moment.until.date}.`);
  } else {
    lines.push("Right now: today is outside the dates this routine covers, so a new one should be generated.");
  }
  return lines;
}

function describeEating({ habits, recentMeals }: CoachContext): string[] {
  if (recentMeals.length === 0) return ["No meals logged yet."];
  const lines = recentMeals.map((meal) => {
    const kcal = meal.kcalMin !== null && meal.kcalMax !== null ? ` (about ${meal.kcalMin} to ${meal.kcalMax} kcal)` : "";
    return `- ${meal.eatenAt.replace("T", " ")}: ${meal.name}${kcal}`;
  });
  if (habits.averageFirstMeal && habits.averageLastMeal) {
    lines.push(
      `Pattern over ${habits.daysLogged} logged days: first meal around ${habits.averageFirstMeal}, last meal around ${habits.averageLastMeal}, eating across about ${habits.averageEatingWindowHours} hours a day, ${habits.lateNightDays} late-night days (after 22:00).`,
    );
  }
  return lines;
}

function describeWaist({ waist }: CoachContext): string[] {
  if (waist.length === 0) return ["No waist measurements logged yet."];
  const first = waist[0]!;
  const latest = waist.at(-1)!;
  const change = Math.round((latest.waistCm - first.waistCm) * 10) / 10;
  return [
    `Latest: ${latest.waistCm} cm on ${latest.measuredOn}.`,
    waist.length > 1 ? `Change since ${first.measuredOn}: ${change > 0 ? "+" : ""}${change} cm.` : "Only one reading so far.",
  ];
}

/** The full system prompt for a conversation with one person. */
export function coachSystemPrompt(context: CoachContext): string {
  const section = (title: string, lines: string[]) => `## ${title}\n${lines.join("\n")}`;
  const weekday = WEEKDAY_NAMES[dayOfWeek(context.now.date)];
  return [
    PERSONA,
    "# About this person",
    section("Profile", describeProfile(context)),
    section(
      "Meals they want to keep",
      context.keptMeals.length ? context.keptMeals.map(describeKeptMeal) : ["None added yet."],
    ),
    section("Their fasting routine", describeRoutine(context)),
    section("Meals logged in the last 7 days", describeEating(context)),
    section("Waist measurements", describeWaist(context)),
    // Kept last because it changes on every message.
    `## Current time\n${weekday} ${context.now.date}, ${context.now.time} (the person's local time)`,
  ].join("\n\n");
}

export const COACH_NOTE_REQUEST = `Write a short note to this person introducing their fasting routine for the days listed above. Speak to them as "you".

In three or four sentences: name the usual eating window, point out the one or two days where the window moves and which kept meal it moves for, and end with one practical tip that fits their logged eating pattern. Only state what the routine and the logged meals above actually show. Plain text only, no greeting line and no list.`;
