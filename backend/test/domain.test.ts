import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { assessTarget, bmiCategory, estimateBody, fastingEligibility } from "../src/domain/body.ts";
import { type KeptMeal, buildPlan, planMoment, summariseHabits } from "../src/domain/fasting.ts";
import { cutOffEdges, cutOffMessage, findPhotoIssues, looksOval, parsePlateBox } from "../src/domain/framing.ts";

describe("body estimates", () => {
  test("uses Asian BMI cut-offs", () => {
    assert.equal(bmiCategory(18.4), "underweight");
    assert.equal(bmiCategory(22.9), "normal");
    assert.equal(bmiCategory(23), "overweight");
    assert.equal(bmiCategory(27.4), "overweight");
    assert.equal(bmiCategory(27.5), "obese");
  });

  test("estimates body fat and waist for a typical adult", () => {
    const result = estimateBody({ heightCm: 175, weightKg: 80, age: 30, gender: "male" });
    assert.equal(result.bmi, 26.1);
    assert.equal(result.bmiCategory, "overweight");
    // Deurenberg: 1.2 * 26.12 + 0.23 * 30 - 10.8 - 5.4 = 22.05
    assert.equal(result.bodyFatPercent, 22);
    // Inverted RFM: 20 * 175 / (64 - 22.05) = 83.4
    assert.equal(result.estimatedWaistCm, 83);
    assert.equal(result.abdominalObesityCutoffCm, 90);
    assert.equal(result.abdominalObesityLikely, false);
    assert.deepEqual(result.healthyWeightKg, { min: 56.7, max: 70.1 });
  });

  test("flags likely abdominal obesity against the cut-off for the gender", () => {
    const man = estimateBody({ heightCm: 170, weightKg: 100, age: 45, gender: "male" });
    assert.equal(man.bmiCategory, "obese");
    assert.equal(man.abdominalObesityLikely, true);
    assert.equal(man.waistRisk, "high");
    const woman = estimateBody({ heightCm: 158, weightKg: 72, age: 40, gender: "female" });
    assert.equal(woman.abdominalObesityCutoffCm, 80);
    assert.equal(woman.abdominalObesityLikely, true);
  });

  test("waist estimate rises with weight", () => {
    const at = (weightKg: number) => estimateBody({ heightCm: 165, weightKg, age: 35, gender: "female" }).estimatedWaistCm;
    assert.ok(at(55) < at(65) && at(65) < at(80));
  });

  test("does not offer fasting to minors or underweight adults", () => {
    assert.equal(fastingEligibility({ heightCm: 170, weightKg: 70, age: 17, gender: "male" }).eligible, false);
    assert.equal(fastingEligibility({ heightCm: 170, weightKg: 50, age: 30, gender: "female" }).eligible, false);
    assert.equal(fastingEligibility({ heightCm: 170, weightKg: 70, age: 30, gender: "female" }).eligible, true);
  });

  test("warns when the target weight is below the healthy range", () => {
    const body = { heightCm: 170, weightKg: 70, age: 30, gender: "female" } as const;
    assert.ok(assessTarget(body, 50).warning);
    const fine = assessTarget(body, 62);
    assert.equal(fine.warning, null);
    assert.equal(fine.changeKg, 8);
    assert.equal(fine.weeksAtHalfKgPerWeek, 16);
  });
});

const weekly = (label: string, dayOfWeek: number, time: string, durationMin = 60): KeptMeal => ({
  label,
  time,
  durationMin,
  dayOfWeek,
  date: null,
});

// 2026-12-07 is a Monday.
const MONDAY = "2026-12-07";
const planFor = (keptMeals: KeptMeal[], extra: Partial<Parameters<typeof buildPlan>[0]> = {}) =>
  buildPlan({ startDate: MONDAY, days: 7, fastingHours: 14, keptMeals, ...extra });
const windowOf = (plan: ReturnType<typeof buildPlan>, weekday: string) => {
  const day = plan.days.find((candidate) => candidate.weekday === weekday)!;
  return `${day.eatStart}-${day.eatEnd}`;
};

describe("fasting planner", () => {
  test("with nothing to keep, every day is the usual 14:10 window", () => {
    const plan = planFor([]);
    assert.equal(plan.days.length, 7);
    assert.deepEqual(plan.defaultWindow, { start: "10:00", end: "20:00" });
    for (const day of plan.days) {
      assert.equal(`${day.eatStart}-${day.eatEnd}`, "10:00-20:00");
      assert.equal(day.status, "standard");
      assert.equal(day.shortFast, false);
    }
    assert.deepEqual(plan.days.slice(1).map((day) => day.fastHoursBefore), [14, 14, 14, 14, 14, 14]);
    assert.equal(plan.summary.daysOnTarget, 7);
  });

  test("16:8 and 12:12 change the window length", () => {
    assert.deepEqual(planFor([], { fastingHours: 16 }).defaultWindow, { start: "12:00", end: "20:00" });
    assert.deepEqual(planFor([], { fastingHours: 12 }).defaultWindow, { start: "08:00", end: "20:00" });
  });

  test("an early kept meal moves that day earlier and ends the day before sooner", () => {
    const plan = planFor([weekly("Dim sum with parents", 0, "09:00", 90)]);
    // Sunday opens for dim sum and still closes after 10 hours.
    assert.equal(windowOf(plan, "Sunday"), "09:00-19:00");
    // Saturday finishes at 19:00 so the fast before dim sum is still 14 hours.
    assert.equal(windowOf(plan, "Saturday"), "10:00-19:00");
    const saturday = plan.days.find((day) => day.weekday === "Saturday")!;
    assert.deepEqual(saturday.notes, ["Finishing earlier so you still get a 14-hour fast before Dim sum with parents tomorrow."]);
    const sunday = plan.days.find((day) => day.weekday === "Sunday")!;
    assert.equal(sunday.fastHoursBefore, 14);
    assert.equal(sunday.shortFast, false);
    assert.deepEqual(sunday.keptMeals, [{ label: "Dim sum with parents", time: "09:00" }]);
    assert.equal(plan.summary.daysOnTarget, 7);
  });

  test("a late kept meal moves that day later and delays the next morning", () => {
    const plan = planFor([weekly("Mamak with friends", 5, "23:00")]);
    const friday = plan.days.find((day) => day.weekday === "Friday")!;
    assert.equal(`${friday.eatStart}-${friday.eatEnd}`, "14:00-00:00");
    assert.equal(friday.eatEndsNextDay, true);
    assert.equal(friday.eatingHours, 10);
    // Saturday waits 14 hours after midnight, then ends at the usual time.
    const saturday = plan.days.find((day) => day.weekday === "Saturday")!;
    assert.equal(`${saturday.eatStart}-${saturday.eatEnd}`, "14:00-20:00");
    assert.equal(saturday.fastHoursBefore, 14);
    assert.deepEqual(saturday.notes, ["Starting later because yesterday's eating ended late."]);
    // Sunday is back to normal.
    assert.equal(windowOf(plan, "Sunday"), "10:00-20:00");
  });

  test("kept meals far apart stretch the day instead of being dropped", () => {
    const plan = planFor([weekly("Breakfast with kids", 3, "07:30"), weekly("Supper", 3, "22:30")]);
    const wednesday = plan.days.find((day) => day.weekday === "Wednesday")!;
    assert.equal(`${wednesday.eatStart}-${wednesday.eatEnd}`, "07:30-23:30");
    assert.equal(wednesday.status, "extended");
    assert.equal(wednesday.eatingHours, 16);
  });

  test("kept meals always win, and a shortened fast is reported honestly", () => {
    const plan = planFor([weekly("Mamak", 5, "23:00"), weekly("Family breakfast", 6, "08:00")]);
    const friday = plan.days.find((day) => day.weekday === "Friday")!;
    assert.equal(`${friday.eatStart}-${friday.eatEnd}`, "14:00-00:00");
    // Friday could not finish early for Saturday's breakfast, so it must not claim it did.
    assert.deepEqual(friday.notes, ["Built around Mamak."]);
    const saturday = plan.days.find((day) => day.weekday === "Saturday")!;
    assert.equal(saturday.eatStart, "08:00");
    assert.equal(saturday.fastHoursBefore, 8);
    assert.equal(saturday.shortFast, true);
    assert.ok(saturday.notes.some((note) => note.includes("shorter than your 14-hour target")));
    assert.equal(plan.summary.daysOnTarget, 6);
  });

  test("a day squeezed between a late night and an early morning explains both ends", () => {
    const plan = planFor([weekly("Mamak", 5, "22:30"), weekly("Dim sum", 0, "09:00", 90)]);
    const saturday = plan.days.find((day) => day.weekday === "Saturday")!;
    // Never shorter than six hours, even when both neighbours pull on it.
    assert.equal(`${saturday.eatStart}-${saturday.eatEnd}`, "13:30-19:30");
    assert.deepEqual(saturday.notes, [
      "Starting later because yesterday's eating ended late.",
      "Finishing earlier to keep the fast before Dim sum tomorrow as long as possible.",
    ]);
    const sunday = plan.days.find((day) => day.weekday === "Sunday")!;
    assert.equal(sunday.fastHoursBefore, 13.5);
    // Sunday ends early only because it started early: nothing is kept on Monday.
    assert.ok(!sunday.notes.some((note) => note.startsWith("Finishing earlier")));
  });

  test("a one-off meal applies only on its date", () => {
    const openHouse: KeptMeal = { label: "Open house", time: "21:30", durationMin: 120, dayOfWeek: null, date: "2026-12-09" };
    const plan = planFor([openHouse]);
    const withMeal = plan.days.filter((day) => day.keptMeals.length > 0);
    assert.deepEqual(withMeal.map((day) => day.date), ["2026-12-09"]);
    assert.equal(`${withMeal[0]!.eatStart}-${withMeal[0]!.eatEnd}`, "13:30-23:30");
  });

  test("looks one day past the end of the plan for an early kept meal", () => {
    // The plan covers Monday only; Tuesday's early breakfast should still shape Monday.
    const plan = planFor([weekly("Breakfast meeting", 2, "07:00")], { days: 1 });
    assert.equal(windowOf(plan, "Monday"), "07:00-17:00");
  });

  test("anchors the usual window on the logged last-meal time", () => {
    // Last meal usually starts around 20:15, so the window runs 11:00 to 21:00.
    assert.deepEqual(planFor([], { usualLastMealMinutes: 20 * 60 + 15 }).defaultWindow, { start: "11:00", end: "21:00" });
    // Very late habits are capped at 21:00, very early ones at 18:00.
    assert.equal(planFor([], { usualLastMealMinutes: 23 * 60 }).defaultWindow.end, "21:00");
    assert.equal(planFor([], { usualLastMealMinutes: 16 * 60 }).defaultWindow.end, "18:00");
  });

  test("says whether it is time to eat or fast", () => {
    const plan = planFor([weekly("Mamak", 5, "23:00")]);
    assert.deepEqual(planMoment(plan, { date: MONDAY, time: "12:30" }), {
      state: "eating",
      until: { date: MONDAY, time: "20:00" },
      minutesRemaining: 450,
    });
    assert.deepEqual(planMoment(plan, { date: MONDAY, time: "21:00" }), {
      state: "fasting",
      until: { date: "2026-12-08", time: "10:00" },
      minutesRemaining: 780,
    });
    // Friday's window runs to midnight, so 23:30 on Friday is still eating time.
    assert.equal(planMoment(plan, { date: "2026-12-11", time: "23:30" }).state, "eating");
    assert.equal(planMoment(plan, { date: "2026-12-12", time: "09:00" }).state, "fasting");
    assert.deepEqual(planMoment(plan, { date: "2026-12-20", time: "12:00" }), { state: "outside_plan" });
    assert.deepEqual(planMoment(plan, { date: "2026-12-06", time: "12:00" }), { state: "outside_plan" });
  });
});

describe("eating habits", () => {
  test("summarises first and last meals per day", () => {
    const habits = summariseHabits([
      "2026-12-01T08:00",
      "2026-12-01T13:00",
      "2026-12-01T20:00",
      "2026-12-02T10:00",
      "2026-12-02T22:30",
    ]);
    assert.equal(habits.daysLogged, 2);
    assert.equal(habits.mealsLogged, 5);
    assert.equal(habits.averageFirstMeal, "09:00");
    assert.equal(habits.averageLastMeal, "21:15");
    assert.equal(habits.averageEatingWindowHours, 12.3);
    assert.equal(habits.lateNightDays, 1);
  });

  test("counts a meal after midnight as the end of the previous day", () => {
    const habits = summariseHabits(["2026-12-01T12:00", "2026-12-02T00:30"]);
    assert.equal(habits.daysLogged, 1);
    assert.equal(habits.averageLastMeal, "00:30");
    assert.equal(habits.averageEatingWindowHours, 12.5);
    assert.equal(habits.lateNightDays, 1);
  });

  test("handles no data", () => {
    const habits = summariseHabits([]);
    assert.equal(habits.daysLogged, 0);
    assert.equal(habits.usualLastMealMinutes, null);
  });
});

describe("photo framing", () => {
  const measured = { brightness: 120, sharpness: 0.8, darkBelow: 45, blurryBelow: 0.2, tiltDegrees: null };
  const seen = (box: number[]) => ({ foodVisible: true, blurry: false, plateBox: parsePlateBox(box) });

  test("reads the model's box and rejects unusable ones", () => {
    assert.deepEqual(parsePlateBox([65, 67, 933, 932]), { xMin: 0.065, yMin: 0.067, xMax: 0.933, yMax: 0.932 });
    assert.equal(parsePlateBox([]), null);
    assert.equal(parsePlateBox([500, 500, 510, 900]), null);
    assert.equal(parsePlateBox([900, 100, 100, 900]), null);
    // Values outside the grid are clamped to the image.
    assert.deepEqual(parsePlateBox([-20, 100, 1040, 900]), { xMin: 0, yMin: 0.1, xMax: 1, yMax: 0.9 });
  });

  test("a plate with background all round has no issues", () => {
    assert.deepEqual(findPhotoIssues({ ...measured, inspection: seen([65, 67, 933, 932]) }), []);
  });

  test("names the cut-off edge and says how to fix it", () => {
    const [issue] = findPhotoIssues({ ...measured, inspection: seen([0, 70, 910, 940]) });
    assert.equal(issue?.code, "cut_off");
    assert.deepEqual(issue?.edges, ["left"]);
    assert.equal(
      issue?.message,
      "The left edge of the plate is cut off. Move the phone left a little, or hold it higher, until the entire plate sits inside the circle.",
    );
    assert.deepEqual(cutOffEdges(parsePlateBox([70, 90, 930, 1000])!), ["bottom"]);
    assert.match(cutOffMessage(["top", "right"]), /^The top and right edges of the plate are cut off\. Move the phone right and up/);
    assert.match(cutOffMessage(["left", "right"]), /Hold the phone higher/);
    assert.match(cutOffMessage(["top", "bottom", "left", "right"]), /^The plate fills the whole photo/);
  });

  test("reports blur, darkness and tilt before anything else is known", () => {
    const codes = (input: Parameters<typeof findPhotoIssues>[0]) => findPhotoIssues(input).map((issue) => issue.code);
    assert.deepEqual(codes({ ...measured, sharpness: 0.12, inspection: null }), ["blurry"]);
    assert.deepEqual(codes({ ...measured, brightness: 20, inspection: null }), ["too_dark"]);
    assert.deepEqual(codes({ ...measured, tiltDegrees: 30, inspection: null }), ["not_from_above"]);
    assert.deepEqual(codes({ ...measured, tiltDegrees: 8, inspection: null }), []);
  });

  test("reports a missing plate or missing food", () => {
    const codes = (inspection: Parameters<typeof findPhotoIssues>[0]["inspection"]) =>
      findPhotoIssues({ ...measured, inspection }).map((issue) => issue.code);
    assert.deepEqual(codes({ foodVisible: false, blurry: false, plateBox: null }), ["no_food"]);
    assert.deepEqual(codes({ foodVisible: true, blurry: false, plateBox: null }), ["no_plate"]);
    assert.deepEqual(codes({ foodVisible: true, blurry: true, plateBox: parsePlateBox([100, 100, 900, 900]) }), ["blurry"]);
  });

  test("spots a plate that looks oval", () => {
    const box = parsePlateBox([106, 94, 896, 902])!;
    assert.equal(looksOval(box, 960, 768), true);
    assert.equal(looksOval(parsePlateBox([65, 67, 933, 932])!, 960, 960), false);
  });
});
