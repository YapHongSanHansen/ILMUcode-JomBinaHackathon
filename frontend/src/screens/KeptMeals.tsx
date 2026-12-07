import { useEffect, useState } from "react";
import { type KeptMeal, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { HeartIcon, PlusIcon, TrashIcon } from "../components/icons.tsx";
import { Button, EmptyState, Eyebrow, Field, IconButton, Notice, PageHeader, Section, Segmented, Sheet, Spinner } from "../components/ui.tsx";
import { WEEKDAYS, WEEKDAYS_SHORT, clock, isoDate, longDate } from "../time.ts";

const IDEAS = [
  { label: "Sunday dim sum with family", dayOfWeek: 0, time: "09:30" },
  { label: "Friday mamak with friends", dayOfWeek: 5, time: "22:30" },
  { label: "Weekday lunch with colleagues", dayOfWeek: 3, time: "12:30" },
];

export function KeptMeals() {
  const { userId, back, navigate } = useApp();
  const [meals, setMeals] = useState<KeptMeal[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getKeptMeals(userId)
      .then((r) => setMeals(r.keptMeals))
      .catch((e) => setError(e.message));
  }, [userId]);

  const update = (next: KeptMeal[]) => {
    setMeals(next);
    setDirty(true);
  };

  const saveAndPlan = async () => {
    if (!meals) return;
    setSaving(true);
    setError(null);
    try {
      await api.putKeptMeals(userId, meals);
      setDirty(false);
      await api.buildPlan(userId);
      navigate({ tab: "today" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const weekly = (meals ?? []).filter((m) => m.dayOfWeek !== null).sort((a, b) => a.dayOfWeek! - b.dayOfWeek! || a.time.localeCompare(b.time));
  const unusedIdeas = IDEAS.filter((idea) => !(meals ?? []).some((m) => m.label === idea.label));
  const oneOff = (meals ?? []).filter((m) => m.date !== null).sort((a, b) => a.date!.localeCompare(b.date!));

  const row = (meal: KeptMeal) => (
    <li key={`${meal.label}-${meal.dayOfWeek}-${meal.date}-${meal.time}`} className="flex items-center gap-3 py-3">
      <span className="flex size-11 shrink-0 flex-col items-center justify-center border border-foreground font-mono text-[11px] uppercase leading-tight">
        {meal.dayOfWeek !== null ? WEEKDAYS_SHORT[meal.dayOfWeek] : meal.date!.slice(5).replace("-", "/")}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{meal.label}</span>
        <span className="font-mono text-xs text-muted-foreground tabular">
          {clock(meal.time)} · {meal.durationMin} min {meal.date && `· ${longDate(meal.date)}`}
        </span>
      </span>
      <IconButton label={`Remove ${meal.label}`} onClick={() => update(meals!.filter((m) => m !== meal))} className="-mr-3 text-muted-foreground">
        <TrashIcon size={18} />
      </IconButton>
    </li>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col animate-fade-in">
      <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar pb-6">
        <PageHeader
          eyebrow="Plan around what matters"
          title="Meals to keep"
          onBack={back}
          action={
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <PlusIcon size={16} /> Add
            </Button>
          }
        />
        <p className="-mt-2 px-5 text-sm text-muted-foreground">
          These always stay. ILMU slides your eating window to cover them, and balances the days around them.
        </p>

        {!meals && !error && (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        )}

        {meals && meals.length === 0 && (
          <div className="px-5 pt-6">
            <EmptyState title="Nothing kept yet" body="Add the family dinners, mamak nights and open houses you don't want to miss." />
          </div>
        )}

        {weekly.length > 0 && (
          <Section className="mt-6" title="Every week">
            <ul className="divide-y divide-border">{weekly.map(row)}</ul>
          </Section>
        )}
        {oneOff.length > 0 && (
          <Section className="mt-6" title="One-off">
            <ul className="divide-y divide-border">{oneOff.map(row)}</ul>
          </Section>
        )}
        {meals && unusedIdeas.length > 0 && (
          <div className="px-5 pt-6">
            <Eyebrow className="mb-2">Ideas</Eyebrow>
            <div className="space-y-2">
              {unusedIdeas.map((idea) => (
                <button
                  key={idea.label}
                  onClick={() => update([...meals, { ...idea, durationMin: 90, date: null }])}
                  className="flex w-full items-center justify-between border border-border px-4 py-3 text-left text-sm hover:border-foreground"
                >
                  <span>
                    {idea.label}
                    <span className="block font-mono text-xs text-muted-foreground">
                      {WEEKDAYS[idea.dayOfWeek]} · {clock(idea.time)}
                    </span>
                  </span>
                  <PlusIcon size={18} />
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 px-5">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
        <Button block size="lg" disabled={!dirty} loading={saving} onClick={saveAndPlan}>
          <HeartIcon size={18} /> Save and rebuild my routine
        </Button>
      </div>

      <AddKeptMeal
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(meal) => {
          update([...(meals ?? []), meal]);
          setAdding(false);
        }}
      />
    </div>
  );
}

function AddKeptMeal({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (meal: KeptMeal) => void }) {
  const [label, setLabel] = useState("");
  const [repeat, setRepeat] = useState<"weekly" | "once">("weekly");
  const [dayOfWeek, setDayOfWeek] = useState(new Date().getDay());
  const [date, setDate] = useState(isoDate());
  const [time, setTime] = useState("19:30");
  const [durationMin, setDurationMin] = useState(90);

  useEffect(() => {
    if (open) setLabel("");
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} title="Keep a meal">
      <div className="space-y-6 pb-2">
        <Field label="What is it?" placeholder="Friday nasi lemak with friends" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
        <div>
          <Eyebrow className="mb-1.5">How often</Eyebrow>
          <Segmented
            label="How often"
            value={repeat}
            onChange={setRepeat}
            options={[
              { value: "weekly", label: "Every week" },
              { value: "once", label: "Just once" },
            ]}
          />
        </div>
        {repeat === "weekly" ? (
          <div>
            <Eyebrow className="mb-1.5">Day</Eyebrow>
            <div className="grid grid-cols-7 border border-foreground">
              {WEEKDAYS_SHORT.map((d, i) => (
                <button
                  key={d}
                  onClick={() => setDayOfWeek(i)}
                  aria-pressed={dayOfWeek === i}
                  className={`h-10 text-xs font-medium ${i > 0 ? "border-l border-foreground" : ""} ${dayOfWeek === i ? "bg-primary text-primary-foreground" : "hover:bg-foreground/8"}`}
                >
                  {d.slice(0, 2)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Field label="Date" type="date" value={date} min={isoDate()} onChange={(e) => setDate(e.target.value)} />
        )}
        <div className="grid grid-cols-2 gap-5">
          <Field label="Starts" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <Field
            label="Lasts"
            type="number"
            inputMode="numeric"
            min={15}
            max={240}
            step={15}
            suffix="min"
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
          />
        </div>
        <Button
          block
          size="lg"
          disabled={!label.trim() || !time || durationMin < 15 || durationMin > 240 || (repeat === "once" && !date)}
          onClick={() =>
            onAdd({
              label: label.trim(),
              time,
              durationMin,
              dayOfWeek: repeat === "weekly" ? dayOfWeek : null,
              date: repeat === "once" ? date : null,
            })
          }
        >
          Add meal
        </Button>
      </div>
    </Sheet>
  );
}
