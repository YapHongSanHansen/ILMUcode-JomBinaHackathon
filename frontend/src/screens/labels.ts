import type { BodyEstimates } from "../api.ts";

export const BMI_LABEL: Record<BodyEstimates["bmiCategory"], string> = {
  underweight: "Underweight",
  normal: "Healthy range",
  overweight: "Overweight",
  obese: "Obese",
};

export const RISK_LABEL: Record<BodyEstimates["waistRisk"], string> = {
  low: "Low risk",
  increased: "Increased risk",
  high: "High risk",
};
