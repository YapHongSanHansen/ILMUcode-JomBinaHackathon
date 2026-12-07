import { useEffect, useState } from "react";
import type { PlanView } from "../api.ts";
import { loadSchedule } from "../lib/schedule.ts";
import { useApp } from "../app-context.tsx";
import { MealGrid } from "../components/MealCards.tsx";
import { CameraIcon, ChatIcon } from "../components/icons.tsx";
import { Button, Eyebrow, PageHeader, cx } from "../components/ui.tsx";
import { MENU, type MealSlot, type Phase, phaseFor, puasaPhase, suggest } from "../lib/meals.ts";
import { isPuasa } from "../lib/puasa.ts";
import { FoodIcon } from "../components/FoodIcon.tsx";
import { isoDate } from "../time.ts";

/** Where the user is in their routine right now, as the inputs phaseFor needs. */
export function phaseFromPlan(plan: PlanView | null): Phase {
  if (!plan || plan.now.state === "outside_plan") return phaseFor("none", null, null, null);
  const day = plan.plan.days.find((d) => d.date === isoDate()) ?? plan.plan.days[0];
  // Measured back from the end, so windows that started yesterday (past midnight) work too.
  const sinceOpen = plan.now.state === "eating" ? day.eatingMinutes - plan.now.minutesRemaining : null;
  if (isPuasa(plan)) return puasaPhase(plan.now.state, sinceOpen, plan.now.minutesRemaining);
  const nextOpen = plan.now.state === "fasting" ? Number(plan.now.until.time.slice(0, 2)) : null;
  return phaseFor(plan.now.state, sinceOpen, plan.now.minutesRemaining, nextOpen);
}

const FILTERS: { value: "now" | MealSlot; label: string }[] = [
  { value: "now", label: "For now" },
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

const PUASA_FILTERS: { value: "now" | MealSlot; label: string }[] = [
  { value: "now", label: "For now" },
  { value: "berbuka", label: "Berbuka" },
  { value: "sahur", label: "Sahur" },
  { value: "snack", label: "Moreh" },
];

export function Eat() {
  const { userId, profile, back, askIlmu, navigate } = useApp();
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [filter, setFilter] = useState<"now" | MealSlot>("now");

  useEffect(() => {
    loadSchedule(userId).then(setPlan).catch(() => setPlan(null));
  }, [userId]);

  const phase = phaseFromPlan(plan);
  const prefs = { eatHealthy: profile.user.eatHealthy, malaysianFood: profile.user.malaysianFood };
  const items =
    filter === "now"
      ? suggest(phase, prefs, 8)
      : suggest({ kind: "meal", slot: filter, label: "", hint: "" }, prefs, MENU.length).filter((m) => m.slots.includes(filter));

  return (
    <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar pb-10">
      <PageHeader eyebrow="Suggested by ILMU" title="What to eat" onBack={back} />

      <div className="px-5">
        <div className="relative overflow-hidden border border-foreground bg-primary p-4 text-primary-foreground">
          <span className="pointer-events-none absolute -right-5 -bottom-6 opacity-25 animate-float">
            <FoodIcon id={isPuasa(plan) ? "kurma" : "nasi-campur"} size={120} strokeWidth={1.2} />
          </span>
          <Eyebrow className="text-primary-foreground/70">Right now</Eyebrow>
          <p className="mt-1 font-serif text-[26px] leading-tight">{phase.label}</p>
          <p className="mt-1 max-w-[28ch] text-sm text-primary-foreground/80">{phase.hint}</p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => navigate({ screen: "snap" })}
              className="pressable flex items-center gap-1.5 border border-primary-foreground/40 px-3 py-1.5 text-xs font-medium hover:bg-primary-foreground/10"
            >
              <CameraIcon size={15} /> Check my plate
            </button>
            <button
              onClick={() => askIlmu(`What should I eat for ${phase.label.toLowerCase()}? I like Malaysian food and want something that fits my routine.`)}
              className="pressable flex items-center gap-1.5 border border-primary-foreground/40 px-3 py-1.5 text-xs font-medium hover:bg-primary-foreground/10"
            >
              <ChatIcon size={15} /> Ask ILMU
            </button>
          </div>
        </div>
      </div>

      <div className="sticky top-0 z-10 mt-5 bg-background/90 backdrop-blur">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-5 py-2">
          {(isPuasa(plan) ? PUASA_FILTERS : FILTERS).map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={cx(
                "pressable h-8 shrink-0 border px-3 text-xs font-medium",
                filter === f.value ? "border-foreground bg-primary text-primary-foreground" : "border-border hover:border-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div key={filter} className="px-5 pt-2">
        <MealGrid items={items} />
      </div>

      <div className="mt-8 px-5">
        <div className="border border-dashed border-border p-4 text-center">
          <p className="font-serif text-lg">Not seeing what you fancy?</p>
          <p className="mt-1 text-sm text-muted-foreground">Tell ILMU what's near you and it will pick the best option on the menu.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => askIlmu("I'm at a mamak and don't know what to order. What's the best choice for my routine?")}>
            I'm at a mamak, help me order
          </Button>
        </div>
      </div>
    </div>
  );
}
