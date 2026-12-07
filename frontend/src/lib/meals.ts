/**
 * A small curated menu of everyday Malaysian meals, used for "what should I eat?" suggestions.
 * Calorie ranges are rough guides for a typical hawker or home portion, not measurements.
 */

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack" | "sahur" | "berbuka";

export type MenuItem = {
  id: string;
  name: string;
  /** Local name or translation shown under the name. */
  alt?: string;
  slots: MealSlot[];
  kcal: [number, number];
  /** 1 = treat, 2 = fine in balance, 3 = a strong everyday choice. */
  balance: 1 | 2 | 3;
  local: boolean;
  /** Gentle on an empty stomach: a good way to break a fast. */
  gentle?: boolean;
  /** Keeps you full for longer: a good last meal before a fast. */
  filling?: boolean;
  why: string;
  tip: string;
};

export const MENU: MenuItem[] = [
  {
    id: "kurma",
    name: "Kurma and water",
    alt: "Dates, air kosong",
    slots: ["berbuka", "sahur", "snack"],
    kcal: [70, 120],
    balance: 3,
    local: true,
    gentle: true,
    why: "The sunnah way to break a fast: quick natural sugar and water before the main meal.",
    tip: "Three dates and a glass of water, pray Maghrib, then have your proper plate.",
  },
  {
    id: "bubur-lambuk",
    name: "Bubur lambuk",
    alt: "Spiced rice porridge",
    slots: ["berbuka", "sahur"],
    kcal: [250, 380],
    balance: 3,
    local: true,
    gentle: true,
    filling: true,
    why: "Warm, soft and easy on an empty stomach, with meat and spices for flavour.",
    tip: "A bowl from the masjid is perfect. Add a boiled egg for more protein.",
  },
  {
    id: "murtabak",
    name: "Murtabak",
    alt: "Bazaar Ramadan favourite",
    slots: ["berbuka"],
    kcal: [550, 800],
    balance: 1,
    local: true,
    why: "Part of the Ramadan bazaar ritual, and worth keeping. Share it.",
    tip: "Split one with the family and fill the rest of your plate with sayur and soup.",
  },
  {
    id: "nasi-campur",
    name: "Nasi campur",
    alt: "Mixed rice · 杂饭",
    slots: ["lunch", "dinner", "sahur", "berbuka"],
    kcal: [450, 650],
    balance: 3,
    local: true,
    filling: true,
    why: "You choose the balance yourself, so it is easy to load up on vegetables and protein.",
    tip: "Two vegetables, one protein, half a scoop of rice. Ask for the kuah on the side.",
  },
  {
    id: "ikan-bakar",
    name: "Ikan bakar with ulam",
    alt: "Grilled fish, raw salad",
    slots: ["lunch", "dinner", "berbuka"],
    kcal: [380, 550],
    balance: 3,
    local: true,
    filling: true,
    why: "Lean protein and fibre that keep you full through the night's fast.",
    tip: "Go easy on the sambal kicap and take a small portion of rice.",
  },
  {
    id: "sup-ayam",
    name: "Sup ayam",
    alt: "Chicken soup with rice or bread",
    slots: ["lunch", "dinner", "berbuka"],
    kcal: [350, 500],
    balance: 3,
    local: true,
    gentle: true,
    why: "Warm and light, which makes it a kind way to break a long fast.",
    tip: "Add extra vegetables. Half a bowl of rice is plenty.",
  },
  {
    id: "telur-separuh-masak",
    name: "Half-boiled eggs and toast",
    alt: "Telur separuh masak, roti bakar",
    slots: ["breakfast", "sahur"],
    kcal: [300, 420],
    balance: 3,
    local: true,
    gentle: true,
    why: "Protein first thing steadies your appetite for the rest of the window.",
    tip: "Wholemeal bread, a thin layer of kaya, and kopi kosong or less sugar.",
  },
  {
    id: "oats",
    name: "Oats with banana",
    slots: ["breakfast", "snack", "sahur"],
    kcal: [280, 380],
    balance: 3,
    local: false,
    gentle: true,
    why: "Slow-release carbs and fibre after a fast, with no sugar spike.",
    tip: "Cook with milk or add a spoon of peanut butter for protein.",
  },
  {
    id: "tosai",
    name: "Tosai with dhal",
    alt: "Thosai",
    slots: ["breakfast", "lunch"],
    kcal: [300, 450],
    balance: 2,
    local: true,
    gentle: true,
    why: "Lighter than roti canai, and the dhal adds protein.",
    tip: "Pick plain tosai and a bowl of dhal over coconut chutney.",
  },
  {
    id: "yong-tau-foo",
    name: "Yong tau foo",
    alt: "酿豆腐, soup style",
    slots: ["lunch", "dinner", "berbuka"],
    kcal: [350, 520],
    balance: 3,
    local: true,
    filling: true,
    why: "You build your own bowl: tofu, vegetables and fish paste in a clear soup.",
    tip: "Choose soup over dry, more vegetables, fewer fried pieces.",
  },
  {
    id: "chicken-rice",
    name: "Steamed chicken rice",
    alt: "Nasi ayam · 海南鸡饭",
    slots: ["lunch", "dinner", "berbuka", "sahur"],
    kcal: [500, 650],
    balance: 2,
    local: true,
    filling: true,
    why: "A filling classic. Steamed over roasted keeps it lighter.",
    tip: "Ask for plain white rice instead of oil rice, and add a side of greens.",
  },
  {
    id: "nasi-lemak",
    name: "Nasi lemak",
    alt: "Coconut rice, sambal",
    slots: ["breakfast", "lunch"],
    kcal: [500, 750],
    balance: 1,
    local: true,
    why: "Yes, you can keep it. Early in your window gives you the whole day to balance it.",
    tip: "Telur rebus over ayam goreng, and skip the extra rice.",
  },
  {
    id: "roti-canai",
    name: "Roti canai",
    slots: ["breakfast"],
    kcal: [300, 450],
    balance: 1,
    local: true,
    why: "A favourite worth keeping, as a treat rather than a habit.",
    tip: "One piece with dhal, and teh tarik kurang manis.",
  },
  {
    id: "mee-sup",
    name: "Mee sup",
    alt: "Noodle soup",
    slots: ["lunch", "dinner", "berbuka"],
    kcal: [380, 520],
    balance: 2,
    local: true,
    gentle: true,
    why: "Soup-based noodles are lighter than fried, and gentle after fasting.",
    tip: "Add a boiled egg or extra chicken for protein.",
  },
  {
    id: "economy-bee-hoon",
    name: "Fish soup bee hoon",
    alt: "鱼片米粉",
    slots: ["lunch", "dinner", "berbuka"],
    kcal: [350, 480],
    balance: 3,
    local: true,
    gentle: true,
    filling: true,
    why: "Sliced fish in clear broth: high protein, low oil.",
    tip: "Skip the evaporated milk version and ask for extra vegetables.",
  },
  {
    id: "rojak-buah",
    name: "Fresh fruit",
    alt: "Papaya, guava, watermelon",
    slots: ["snack", "sahur", "berbuka"],
    kcal: [80, 160],
    balance: 3,
    local: true,
    gentle: true,
    why: "A sweet fix with fibre and water.",
    tip: "Whole fruit beats fruit juice.",
  },
  {
    id: "kacang",
    name: "Kacang rebus",
    alt: "Boiled peanuts",
    slots: ["snack"],
    kcal: [150, 250],
    balance: 3,
    local: true,
    why: "Protein and healthy fat that tide you over until your next meal.",
    tip: "A small handful is enough.",
  },
  {
    id: "tauhu-bakar",
    name: "Tauhu bakar",
    alt: "Grilled tofu, peanut sauce",
    slots: ["snack", "dinner", "berbuka"],
    kcal: [250, 380],
    balance: 2,
    local: true,
    filling: true,
    why: "Plant protein with crunchy vegetables.",
    tip: "Ask for the sauce on the side.",
  },
  {
    id: "dim-sum-steamed",
    name: "Steamed dim sum",
    alt: "Har gow, siu mai, bao",
    slots: ["breakfast", "lunch"],
    kcal: [400, 650],
    balance: 2,
    local: true,
    why: "A family favourite. Steamed baskets are the lighter half of the menu.",
    tip: "Share plates, favour steamed over fried, and add a plate of greens.",
  },
];

const SLOT_BY_HOUR = (hour: number): MealSlot => (hour < 11 ? "breakfast" : hour < 16 ? "lunch" : "dinner");

export type Phase =
  | { kind: "sahur"; label: string; hint: string }
  | { kind: "berbuka"; label: string; hint: string }
  | { kind: "break-fast"; label: string; hint: string }
  | { kind: "meal"; slot: MealSlot; label: string; hint: string }
  | { kind: "last-meal"; label: string; hint: string }
  | { kind: "next-window"; slot: MealSlot; label: string; hint: string };

/** What kind of meal makes sense now, given where the user is in their routine. */
export function phaseFor(state: "eating" | "fasting" | "none", minutesSinceOpen: number | null, minutesToChange: number | null, nextOpenHour: number | null): Phase {
  const hour = new Date().getHours();
  if (state === "eating" && minutesSinceOpen !== null && minutesSinceOpen < 90) {
    return { kind: "break-fast", label: "Break your fast", hint: "Start gentle: protein and something warm." };
  }
  if (state === "eating" && minutesToChange !== null && minutesToChange <= 120) {
    return { kind: "last-meal", label: "Your last meal", hint: "Something filling to carry you through the fast." };
  }
  if (state === "fasting" && minutesToChange !== null && minutesToChange <= 120) {
    return { kind: "break-fast", label: "Break your fast", hint: "Your window opens soon. Plan a gentle first meal." };
  }
  if (state === "fasting") {
    const slot = SLOT_BY_HOUR(nextOpenHour ?? 10);
    return { kind: "next-window", slot, label: "For your next window", hint: "Decide now and it's easier to stick to." };
  }
  const slot = SLOT_BY_HOUR(hour);
  return { kind: "meal", slot, label: slot === "breakfast" ? "Breakfast ideas" : slot === "lunch" ? "Lunch ideas" : "Dinner ideas", hint: "Balanced picks you can find at any kopitiam." };
}

/** The Puasa version: berbuka at maghrib, sahur before imsak, a light moreh in between. */
export function puasaPhase(state: "eating" | "fasting", minutesSinceOpen: number | null, minutesToChange: number): Phase {
  if (state === "fasting") {
    return minutesToChange <= 180
      ? { kind: "berbuka", label: "Plan your berbuka", hint: "Kurma and water first, then a balanced plate. Go easy at the bazaar." }
      : { kind: "berbuka", label: "For berbuka tonight", hint: "Decide now and the bazaar is easier to walk past." };
  }
  if (minutesSinceOpen !== null && minutesSinceOpen < 120) {
    return { kind: "berbuka", label: "Berbuka", hint: "Start with kurma and water, then protein, vegetables and a little rice." };
  }
  if (minutesToChange <= 240) {
    return { kind: "sahur", label: "Sahur", hint: "Slow-release food and plenty of water to carry you to maghrib." };
  }
  return { kind: "meal", slot: "snack", label: "Moreh", hint: "If you're hungry after tarawih, keep it light." };
}

/** A stable shuffle that changes once a day, so suggestions feel fresh without jumping around. */
function dailyOrder(items: MenuItem[]): MenuItem[] {
  const seed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const score = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0) + seed) % 9973, seed % 97);
  return items.slice().sort((a, b) => score(a.id) - score(b.id));
}

export function suggest(phase: Phase, prefs: { eatHealthy: boolean; malaysianFood: boolean }, count = 6): MenuItem[] {
  let pool = MENU.filter((item) => {
    if (phase.kind === "sahur") return item.slots.includes("sahur");
    if (phase.kind === "berbuka") return item.slots.includes("berbuka");
    if (phase.kind === "break-fast") return item.gentle;
    if (phase.kind === "last-meal") return item.filling;
    return item.slots.includes(phase.slot);
  });
  if (pool.length < 3) pool = MENU;
  const ranked = dailyOrder(pool).sort((a, b) => {
    const score = (m: MenuItem) => (prefs.eatHealthy ? m.balance * 2 : m.balance) + (prefs.malaysianFood && m.local ? 2 : 0);
    return score(b) - score(a);
  });
  // Keep one treat in the list when the user wants Malaysian food: the point is not giving it up.
  const treat = prefs.malaysianFood ? ranked.find((m) => m.balance === 1) : undefined;
  const picks = ranked.filter((m) => m.balance > 1 || (!treat && !prefs.malaysianFood)).slice(0, treat ? count - 1 : count);
  return treat ? [...picks, treat] : picks;
}

export const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
  sahur: "Sahur",
  berbuka: "Berbuka",
};
