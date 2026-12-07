/**
 * A quick balance check of a photographed plate, from the item names and calorie ranges the
 * calorie estimate returns. The backend gives no macros, so each item is sorted into a food group
 * by keyword (English, Malay and Chinese names), weighted by its share of the plate's calories.
 * It is a nudge, not a nutritional analysis.
 */

import type { EstimateItem } from "../api.ts";
import { isoDate } from "../time.ts";

type Group = "protein" | "veg" | "carb" | "fried" | "sweet";

const KEYWORDS: Record<Group, string[]> = {
  protein: [
    "chicken", "ayam", "鸡", "egg", "telur", "蛋", "fish", "ikan", "鱼", "prawn", "udang", "虾", "sotong", "squid", "beef", "daging",
    "牛", "mutton", "kambing", "lamb", "pork", "猪", "tofu", "tauhu", "豆腐", "tempeh", "tempe", "dhal", "dal", "lentil", "bean",
    "kacang", "peanut", "anchov", "ikan bilis", "bilis", "shrimp", "crab", "ketam", "duck", "itik", "鸭", "yogurt", "milk", "susu",
    "cheese", "char siu", "叉烧", "satay", "sate", "rendang", "fish ball", "meatball", "bebola",
  ],
  veg: [
    "vegetable", "sayur", "菜", "kangkung", "spinach", "bayam", "broccoli", "cabbage", "kubis", "kobis", "salad", "ulam", "cucumber",
    "timun", "carrot", "lobak", "tomato", "bean sprout", "taugeh", "okra", "bendi", "lady's finger", "long bean", "kacang panjang",
    "eggplant", "terung", "brinjal", "choy", "kailan", "kai lan", "sawi", "mushroom", "cendawan", "pucuk", "petai", "lettuce",
    "pumpkin", "labu", "kerabu", "acar", "fruit", "buah", "papaya", "betik",
  ],
  carb: [
    "rice", "nasi", "饭", "noodle", "mee", "mi ", "面", "bee hoon", "beehoon", "bihun", "米粉", "kuey teow", "kway teow", "粿条", "roti",
    "bread", "toast", "chapati", "capati", "naan", "tosai", "thosai", "dosa", "idli", "potato", "kentang", "pasta", "lontong", "ketupat",
    "pulut", "porridge", "bubur", "congee", "粥", "pau", "bun", "oat",
  ],
  fried: ["fried", "goreng", "炸", "crispy", "rangup", "keropok", "cracker", "fritter", "cucur", "pisang goreng", "popiah goreng"],
  sweet: ["kuih", "cake", "kek", "dessert", "cendol", "ais kacang", "sweet", "manis", "syrup", "sirap", "teh tarik", "milo", "kaya"],
};

function groupsOf(name: string): Set<Group> {
  const lower = ` ${name.toLowerCase()} `;
  const found = new Set<Group>();
  for (const [group, words] of Object.entries(KEYWORDS) as [Group, string[]][]) {
    if (words.some((w) => lower.includes(w))) found.add(group);
  }
  return found;
}

export type PlateCheck = {
  /** Share of the plate's calories, 0 to 1, per group. Items can count towards more than one group. */
  share: Record<"protein" | "veg" | "carb", number>;
  hasProtein: boolean;
  hasVeg: boolean;
  carbHeavy: boolean;
  fried: boolean;
  sweet: boolean;
  /** 0 to 3: protein, vegetables, rice/noodles in proportion. */
  score: number;
  headline: string;
  tips: string[];
};

export function checkPlate(items: EstimateItem[]): PlateCheck {
  const mid = (i: EstimateItem) => (i.kcalMin + i.kcalMax) / 2;
  const total = items.reduce((t, i) => t + mid(i), 0) || 1;
  const share = { protein: 0, veg: 0, carb: 0 };
  let fried = false;
  let sweet = false;
  for (const item of items) {
    const groups = groupsOf(`${item.name} ${item.portion}`);
    const weight = mid(item) / total;
    if (groups.has("protein")) share.protein += weight;
    if (groups.has("veg")) share.veg += weight;
    if (groups.has("carb")) share.carb += weight;
    if (groups.has("fried")) fried = true;
    if (groups.has("sweet")) sweet = true;
  }
  // Vegetables carry few calories, so any vegetable item counts as present.
  const hasVeg = items.some((i) => groupsOf(`${i.name} ${i.portion}`).has("veg"));
  const hasProtein = share.protein >= 0.15;
  const carbHeavy = share.carb >= 0.55;
  const score = Number(hasProtein) + Number(hasVeg) + Number(!carbHeavy);

  const tips: string[] = [];
  if (!hasProtein) tips.push("Add a protein: a telur rebus, a piece of ikan or ayam, or tauhu. It keeps you full until your next meal.");
  if (!hasVeg) tips.push("Add a vegetable: a side of sayur, ulam or kangkung fills half the plate for very few calories.");
  if (carbHeavy) tips.push("Rice or noodles make up most of this plate. Try half a scoop next time and fill the space with vegetables.");
  if (fried) tips.push("Some of this is fried. Grilled, steamed or soup-based versions give you the same taste for less oil.");
  if (sweet) tips.push("Watch the sugar: kurang manis drinks and fruit instead of kuih help after a fast.");
  if (tips.length === 0) tips.push("Protein, vegetables and a sensible portion of carbs. Keep plates like this coming.");

  const headline =
    score === 3 ? "Well balanced plate" : score === 2 ? "Nearly there" : hasProtein ? "Needs more balance" : "Low on protein";

  return { share, hasProtein, hasVeg, carbHeavy, fried, sweet, score, headline, tips };
}

/** A prompt for ILMU about this plate, sent through the normal chat. */
export function askAboutPlate(dishName: string, items: EstimateItem[], firstMeal: boolean): string {
  const list = items.map((i) => `${i.name} (${i.portion}, ${i.kcalMin}-${i.kcalMax} kcal)`).join("; ");
  return `${firstMeal ? "This is my first meal today, breaking my fast" : "I just ate this"}: ${dishName || "a plate"} with ${list}. Did I get enough protein and vegetables? What should I add or change, and what should my next meal be?`;
}

// ---------------------------------------------------------------- first meal of the day

export type FirstMealRecord = { date: string; dishName: string; kcalMin: number; kcalMax: number; score: number; headline: string };

const KEY = "bbm.firstMeal";

export function getFirstMeal(date = isoDate()): FirstMealRecord | null {
  try {
    const record = JSON.parse(localStorage.getItem(KEY) ?? "null") as FirstMealRecord | null;
    return record?.date === date ? record : null;
  } catch {
    return null;
  }
}

export function saveFirstMeal(record: FirstMealRecord): void {
  localStorage.setItem(KEY, JSON.stringify(record));
}
