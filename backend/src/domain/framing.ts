/**
 * Decides whether a plate photo is framed well enough to estimate from.
 *
 * The vision model is only asked where the plate is. Whether an edge is cut off, and what
 * the user should do about it, is worked out here so the answer is consistent and exact.
 */

export const EDGES = ["top", "bottom", "left", "right"] as const;
export type Edge = (typeof EDGES)[number];

/** Plate bounding box as fractions of the image: 0,0 is top-left and 1,1 bottom-right. */
export type PlateBox = { xMin: number; yMin: number; xMax: number; yMax: number };

export type PhotoIssueCode = "too_dark" | "blurry" | "no_food" | "no_plate" | "cut_off" | "not_from_above";
export type PhotoIssue = { code: PhotoIssueCode; message: string; edges?: Edge[] };

/** A plate edge closer to the border than this (2% of the image) counts as cut off. */
const EDGE_MARGIN = 0.02;
/** Phone tilt (degrees from flat) above which the shot is not "from directly above". */
export const MAX_TILT_DEGREES = 15;
/** A round plate seen from above is as wide as it is tall. Below this it looks oval. */
const OVAL_BELOW = 0.85;

/** Parse the model's [x_min, y_min, x_max, y_max] on a 0 to 1000 grid. Null if unusable. */
export function parsePlateBox(raw: readonly number[] | null | undefined): PlateBox | null {
  if (!raw || raw.length !== 4 || raw.some((value) => !Number.isFinite(value))) return null;
  const [xMin, yMin, xMax, yMax] = raw.map((value) => Math.min(Math.max(value / 1000, 0), 1)) as [
    number,
    number,
    number,
    number,
  ];
  // A box that is inverted or tiny is not a plate.
  if (xMax - xMin < 0.1 || yMax - yMin < 0.1) return null;
  return { xMin, yMin, xMax, yMax };
}

export function cutOffEdges(box: PlateBox): Edge[] {
  const edges: Edge[] = [];
  if (box.yMin <= EDGE_MARGIN) edges.push("top");
  if (box.yMax >= 1 - EDGE_MARGIN) edges.push("bottom");
  if (box.xMin <= EDGE_MARGIN) edges.push("left");
  if (box.xMax >= 1 - EDGE_MARGIN) edges.push("right");
  return edges;
}

/** True when the plate appears clearly oval, which usually means an angled shot. */
export function looksOval(box: PlateBox, imageWidth: number, imageHeight: number): boolean {
  const width = (box.xMax - box.xMin) * imageWidth;
  const height = (box.yMax - box.yMin) * imageHeight;
  return Math.min(width, height) / Math.max(width, height) < OVAL_BELOW;
}

function list(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

export function cutOffMessage(edges: Edge[]): string {
  const where =
    edges.length === 4
      ? "The plate fills the whole photo, so its edges are cut off"
      : `The ${list(edges)} ${edges.length === 1 ? "edge" : "edges"} of the plate ${edges.length === 1 ? "is" : "are"} cut off`;
  const horizontal = edges.includes("left") !== edges.includes("right");
  const vertical = edges.includes("top") !== edges.includes("bottom");
  // If one side is cut and the opposite is not, shifting the phone fixes it; otherwise raise it.
  const shifts: string[] = [];
  if (horizontal) shifts.push(edges.includes("left") ? "left" : "right");
  if (vertical) shifts.push(edges.includes("top") ? "up" : "down");
  const fix =
    shifts.length > 0 && edges.length <= 2
      ? `Move the phone ${list(shifts)} a little, or hold it higher`
      : "Hold the phone higher";
  return `${where}. ${fix}, until the entire plate sits inside the circle.`;
}

export const ISSUE_MESSAGES = {
  too_dark: "The photo is too dark. Move to a brighter spot or turn on a light, then take it again.",
  blurry: "The photo is blurry. Hold the phone steady, tap the plate to focus, then take it again.",
  no_food: "I can't see any food in this photo. Point the camera at your plate and take it again.",
  no_plate:
    "I can't find the edge of the plate. Make sure the whole plate is inside the circle with a little of the table showing around it.",
  not_from_above: "The photo was taken at an angle. Hold the phone flat, directly above the plate, and take it again.",
} as const satisfies Partial<Record<PhotoIssueCode, string>>;

export type FramingInput = {
  brightness: number;
  sharpness: number;
  darkBelow: number;
  blurryBelow: number;
  /** Null until the vision model has looked at the photo. */
  inspection: { foodVisible: boolean; blurry: boolean; plateBox: PlateBox | null } | null;
  /** Phone tilt from flat in degrees, as measured by the device, when the client sends it. */
  tiltDegrees: number | null;
};

/** Problems the user must fix before an estimate is made. Empty means the photo is usable. */
export function findPhotoIssues(input: FramingInput): PhotoIssue[] {
  const issues: PhotoIssue[] = [];
  if (input.brightness < input.darkBelow) issues.push({ code: "too_dark", message: ISSUE_MESSAGES.too_dark });
  if (input.sharpness < input.blurryBelow || input.inspection?.blurry) {
    issues.push({ code: "blurry", message: ISSUE_MESSAGES.blurry });
  }
  if (input.tiltDegrees !== null && input.tiltDegrees > MAX_TILT_DEGREES) {
    issues.push({ code: "not_from_above", message: ISSUE_MESSAGES.not_from_above });
  }
  if (input.inspection) {
    if (!input.inspection.foodVisible) {
      issues.push({ code: "no_food", message: ISSUE_MESSAGES.no_food });
    } else if (!input.inspection.plateBox) {
      issues.push({ code: "no_plate", message: ISSUE_MESSAGES.no_plate });
    } else {
      const edges = cutOffEdges(input.inspection.plateBox);
      if (edges.length > 0) issues.push({ code: "cut_off", message: cutOffMessage(edges), edges });
    }
  }
  return issues;
}
