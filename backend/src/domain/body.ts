/**
 * Body estimates from height, weight, age and gender.
 *
 * Everything here is a population-level estimate, not a measurement. The waist figure in
 * particular is a starting point until the user logs a real tape-measure reading.
 */

export type Gender = "male" | "female";

export type BodyInput = {
  heightCm: number;
  weightKg: number;
  age: number;
  gender: Gender;
};

export type BmiCategory = "underweight" | "normal" | "overweight" | "obese";
export type WaistRisk = "low" | "increased" | "high";
export type BodyShape = "lean" | "balanced" | "central" | "high_central";

export type BodyEstimates = {
  bmi: number;
  bmiCategory: BmiCategory;
  /** Healthy weight range for this height (BMI 18.5 to 22.9). */
  healthyWeightKg: { min: number; max: number };
  bodyFatPercent: number;
  estimatedWaistCm: number;
  waistToHeightRatio: number;
  waistRisk: WaistRisk;
  /** Waist at or above this (cm) counts as abdominal obesity for this gender. */
  abdominalObesityCutoffCm: number;
  abdominalObesityLikely: boolean;
  bodyShape: BodyShape;
  bodyShapeLabel: string;
};

/** Asian BMI cut-offs, as used in Malaysian clinical guidance: 23 overweight, 27.5 obese. */
const BMI_NORMAL_MIN = 18.5;
const BMI_OVERWEIGHT_MIN = 23;
const BMI_OBESE_MIN = 27.5;

/** Abdominal obesity cut-offs for Asian adults (cm). */
const WAIST_CUTOFF_CM: Record<Gender, number> = { male: 90, female: 80 };

const SHAPE_LABELS: Record<BodyShape, string> = {
  lean: "Lean, with little weight around the middle",
  balanced: "Balanced, with weight spread evenly",
  central: "Carrying some weight around the middle",
  high_central: "Carrying most weight around the middle",
};

export function calculateBmi(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

export function bmiCategory(bmi: number): BmiCategory {
  if (bmi < BMI_NORMAL_MIN) return "underweight";
  if (bmi < BMI_OVERWEIGHT_MIN) return "normal";
  if (bmi < BMI_OBESE_MIN) return "overweight";
  return "obese";
}

/** Deurenberg et al. (1991): adult body fat % from BMI, age and sex. */
export function estimateBodyFatPercent(input: BodyInput): number {
  const bmi = calculateBmi(input.weightKg, input.heightCm);
  const sex = input.gender === "male" ? 1 : 0;
  const bodyFat = 1.2 * bmi + 0.23 * input.age - 10.8 * sex - 5.4;
  return clamp(bodyFat, 3, 65);
}

/**
 * Waist estimate, by solving the Relative Fat Mass equation (Woolcott & Bergman, 2018)
 * for waist: RFM = 64 - 20 * (height / waist) + 12 * (1 if female), using the body fat
 * estimate above in place of RFM.
 */
export function estimateWaistCm(input: BodyInput): number {
  const bodyFat = estimateBodyFatPercent(input);
  const femaleTerm = input.gender === "female" ? 12 : 0;
  const denominator = Math.max(64 + femaleTerm - bodyFat, 10);
  return clamp((20 * input.heightCm) / denominator, 50, 200);
}

export function waistRisk(waistToHeightRatio: number): WaistRisk {
  if (waistToHeightRatio < 0.5) return "low";
  if (waistToHeightRatio < 0.6) return "increased";
  return "high";
}

function bodyShape(waistToHeightRatio: number): BodyShape {
  if (waistToHeightRatio < 0.43) return "lean";
  if (waistToHeightRatio < 0.5) return "balanced";
  if (waistToHeightRatio < 0.6) return "central";
  return "high_central";
}

export function estimateBody(input: BodyInput): BodyEstimates {
  const bmi = calculateBmi(input.weightKg, input.heightCm);
  const heightM = input.heightCm / 100;
  const waistCm = estimateWaistCm(input);
  const ratio = waistCm / input.heightCm;
  const shape = bodyShape(ratio);
  const cutoff = WAIST_CUTOFF_CM[input.gender];
  return {
    bmi: round(bmi, 1),
    bmiCategory: bmiCategory(bmi),
    healthyWeightKg: {
      min: round(BMI_NORMAL_MIN * heightM * heightM, 1),
      max: round(22.9 * heightM * heightM, 1),
    },
    bodyFatPercent: round(estimateBodyFatPercent(input), 1),
    estimatedWaistCm: round(waistCm, 0),
    waistToHeightRatio: round(ratio, 2),
    waistRisk: waistRisk(ratio),
    abdominalObesityCutoffCm: cutoff,
    abdominalObesityLikely: waistCm >= cutoff,
    bodyShape: shape,
    bodyShapeLabel: SHAPE_LABELS[shape],
  };
}

export type TargetAssessment = {
  targetBmi: number;
  targetBmiCategory: BmiCategory;
  /** Positive means weight to lose, negative means weight to gain. */
  changeKg: number;
  /** At a steady 0.5 kg a week. Null when there is nothing to lose. */
  weeksAtHalfKgPerWeek: number | null;
  warning: string | null;
};

export function assessTarget(input: BodyInput, targetWeightKg: number): TargetAssessment {
  const targetBmi = calculateBmi(targetWeightKg, input.heightCm);
  const changeKg = input.weightKg - targetWeightKg;
  const category = bmiCategory(targetBmi);
  return {
    targetBmi: round(targetBmi, 1),
    targetBmiCategory: category,
    changeKg: round(changeKg, 1),
    weeksAtHalfKgPerWeek: changeKg > 0 ? Math.ceil(changeKg / 0.5) : null,
    warning:
      category === "underweight"
        ? "This target is below the healthy range for your height. Pick a target inside the healthy range, or check with a doctor first."
        : null,
  };
}

export type FastingEligibility = { eligible: true } | { eligible: false; reason: string };

/** Fasting plans are only offered to adults who are not underweight. */
export function fastingEligibility(input: BodyInput): FastingEligibility {
  if (input.age < 18) {
    return {
      eligible: false,
      reason: "Fasting routines are for adults aged 18 and above. Please speak to a doctor or dietitian instead.",
    };
  }
  if (bmiCategory(calculateBmi(input.weightKg, input.heightCm)) === "underweight") {
    return {
      eligible: false,
      reason: "Your weight is below the healthy range for your height, so fasting is not recommended. Please speak to a doctor or dietitian.",
    };
  }
  return { eligible: true };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
