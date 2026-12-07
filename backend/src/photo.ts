import sharp from "sharp";
import { AppError } from "./errors.ts";

export type PreparedPhoto = {
  /** JPEG, upright, at most 1024 px on the long side: what the vision model sees. */
  jpeg: Buffer;
  width: number;
  height: number;
  /**
   * How much fine detail the photo has compared with coarse detail. A sharp photo keeps
   * detail at every scale; a blurry one loses the fine scales first, so this drops.
   * Being a ratio, it does not depend on how bright or how textured the food is.
   */
  sharpness: number;
  /** Mean brightness, 0 (black) to 255 (white). */
  brightness: number;
};

const MODEL_MAX_SIDE = 1024;
const MIN_SIDE = 320;
/** Detail is measured at each of these sizes (long side, px) and compared between neighbours. */
const DETAIL_SCALES = [512, 256, 128] as const;

/**
 * Calibrated on sample plate photos: sharp ones scored 0.4 to 1.5, the same photos with a
 * mild blur 0.25 to 0.5, and with a clearly visible blur 0.10 to 0.13.
 */
export const BLURRY_BELOW = 0.2;
export const DARK_BELOW = 45;

/** Decode an uploaded photo, normalise it, and measure sharpness and brightness. */
export async function preparePhoto(input: Buffer): Promise<PreparedPhoto> {
  try {
    // rotate() with no arguments applies the EXIF orientation that phone cameras record.
    const upright = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: MODEL_MAX_SIDE, height: MODEL_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    const { width, height } = upright.info;
    if (Math.min(width, height) < MIN_SIDE) {
      throw new AppError(400, "photo_too_small", "That photo is too small. Please take a new one with the camera.");
    }
    const greys = await Promise.all(
      DETAIL_SCALES.map((side) =>
        sharp(upright.data)
          .greyscale()
          .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
          .raw()
          .toBuffer({ resolveWithObject: true }),
      ),
    );
    const detail = greys.map((grey) => laplacianVariance(grey.data, grey.info.width, grey.info.height));
    const ratios = detail.slice(1).map((coarser, index) => (coarser > 0 ? detail[index]! / coarser : 0));
    return {
      jpeg: upright.data,
      width,
      height,
      sharpness: Math.min(...ratios),
      brightness: mean(greys[0]!.data),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "invalid_photo", "That file is not a photo I can read. Please send a JPEG, PNG or WebP image.");
  }
}

function mean(pixels: Uint8Array): number {
  let sum = 0;
  for (const value of pixels) sum += value;
  return sum / pixels.length;
}

/** Variance of a 4-neighbour Laplacian over a greyscale image: a standard focus measure. */
export function laplacianVariance(pixels: Uint8Array, width: number, height: number): number {
  let sum = 0;
  let sumOfSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;
      const value =
        pixels[index - width]! +
        pixels[index + width]! +
        pixels[index - 1]! +
        pixels[index + 1]! -
        4 * pixels[index]!;
      sum += value;
      sumOfSquares += value * value;
      count++;
    }
  }
  if (count === 0) return 0;
  const average = sum / count;
  return sumOfSquares / count - average * average;
}
