import { useCallback, useEffect, useState } from "react";
import { type Habits, type Meal, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { BackIcon, CameraIcon, ChevronIcon, PlusIcon, TrashIcon } from "../components/icons.tsx";
import { Badge, Button, EmptyState, Eyebrow, Field, IconButton, Notice, PageHeader, Section, Sheet, Spinner, Stat, cx } from "../components/ui.tsx";
import { WEEKDAYS_SHORT, addDays, hhmm, isoDate, longDate, parseDate, shortDate } from "../time.ts";

export function Log() {
  const { userId, navigate } = useApp();
  const today = isoDate();
  const [weekEnd, setWeekEnd] = useState(today);
  const [selected, setSelected] = useState(today);
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [habits, setHabits] = useState<Habits | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const weekStart = addDays(weekEnd, -6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await api.listMeals(userId, weekStart, weekEnd);
      setMeals(result.meals);
      setHabits(result.habits);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load meals.");
    }
  }, [userId, weekStart, weekEnd]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (meal: Meal) => {
    setMeals((current) => current?.filter((m) => m.id !== meal.id) ?? null);
    try {
      await api.deleteMeal(userId, meal.id);
    } catch {
      /* restore on failure */
    }
    void load();
  };

  const byDay = (date: string) => (meals ?? []).filter((m) => m.eatenAt.startsWith(date)).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
  const dayMeals = byDay(selected);
  const dayKcal = dayMeals.reduce(
    (sum, m) => (m.kcalMin !== null && m.kcalMax !== null ? { min: sum.min + m.kcalMin, max: sum.max + m.kcalMax, any: true } : sum),
    { min: 0, max: 0, any: false },
  );

  return (
    <div className="pb-8">
      <PageHeader
        eyebrow="Meal calendar"
        title="What you ate"
        action={
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PlusIcon size={16} /> Log
          </Button>
        }
      />

      {habits && habits.daysLogged < 7 && weekEnd === today && (
        <div className="px-5 pb-4">
          <div className="border border-foreground p-4">
            <div className="flex items-baseline justify-between">
              <p className="font-serif text-lg">Record your first week</p>
              <span className="font-mono text-sm tabular">{habits.daysLogged}/7</span>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className={cx("h-1.5", i < habits.daysLogged ? "bg-foreground" : "bg-border")} />
              ))}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Log what you eat and when. After three days, ILMU fits your routine to your own rhythm instead of the default.
            </p>
          </div>
        </div>
      )}

      {/* week strip */}
      <div className="flex items-center px-2">
        <IconButton label="Previous week" onClick={() => setWeekEnd(addDays(weekEnd, -7))}>
          <BackIcon size={18} />
        </IconButton>
        <div className="grid flex-1 grid-cols-7">
          {days.map((date) => {
            const count = byDay(date).length;
            const active = date === selected;
            return (
              <button
                key={date}
                onClick={() => setSelected(date)}
                aria-pressed={active}
                className={cx("flex flex-col items-center gap-1 py-2 transition-colors", active ? "bg-primary text-primary-foreground" : "hover:bg-foreground/8")}
              >
                <span className={cx("font-mono text-[11px] uppercase", !active && "text-muted-foreground")}>{WEEKDAYS_SHORT[parseDate(date).getDay()].slice(0, 2)}</span>
                <span className={cx("font-mono text-lg leading-none tabular", date === today && !active && "underline underline-offset-4")}>{parseDate(date).getDate()}</span>
                <span className="flex h-1.5 gap-0.5">
                  {Array.from({ length: Math.min(count, 4) }, (_, i) => (
                    <span key={i} className={cx("size-1.5", active ? "bg-primary-foreground" : "bg-foreground")} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <IconButton label="Next week" disabled={weekEnd >= today} onClick={() => setWeekEnd(addDays(weekEnd, 7) > today ? today : addDays(weekEnd, 7))}>
          <ChevronIcon size={18} />
        </IconButton>
      </div>

      <Section
        className="mt-5"
        title={longDate(selected)}
        action={dayKcal.any ? <span className="font-mono text-[11px] tabular text-muted-foreground">{dayKcal.min}–{dayKcal.max} kcal</span> : undefined}
      >
        {error && <Notice tone="error">{error}</Notice>}
        {!meals && !error && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}
        {meals && dayMeals.length === 0 && (
          <EmptyState
            title="Nothing logged"
            body={selected === today ? "Had something already? Log it, or snap your plate for a calorie range." : `No meals recorded on ${shortDate(selected)}.`}
            action={
              <div className="flex justify-center gap-2">
                <Button size="sm" onClick={() => setAdding(true)}>
                  <PlusIcon size={16} /> Log meal
                </Button>
                {selected === today && (
                  <Button size="sm" variant="outline" onClick={() => navigate({ screen: "snap" })}>
                    <CameraIcon size={16} /> Snap
                  </Button>
                )}
              </div>
            }
          />
        )}
        {dayMeals.length > 0 && (
          <ol className="relative">
            {dayMeals.map((meal) => (
              <li key={meal.id} className="group flex gap-3 border-b border-border py-3 animate-rise">
                <span className="w-12 shrink-0 pt-0.5 font-mono text-sm tabular">{meal.eatenAt.slice(11, 16)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{meal.name}</span>
                    {meal.source === "photo" && <Badge tone="info">Photo</Badge>}
                  </span>
                  {meal.note && <span className="mt-0.5 block text-sm text-muted-foreground">{meal.note}</span>}
                  {meal.kcalMin !== null && (
                    <span className="mt-0.5 block font-mono text-xs text-muted-foreground tabular">
                      {meal.kcalMin}–{meal.kcalMax} kcal
                    </span>
                  )}
                </span>
                <IconButton label={`Delete ${meal.name}`} onClick={() => remove(meal)} className="-my-2 -mr-3 text-muted-foreground">
                  <TrashIcon size={18} />
                </IconButton>
              </li>
            ))}
          </ol>
        )}
      </Section>

      {habits && habits.mealsLogged > 0 && (
        <Section className="mt-8" title="Your rhythm this week">
          <div className="grid grid-cols-2 gap-px border border-border bg-border">
            <div className="bg-card p-3">
              <Stat label="First meal" value={habits.averageFirstMeal ?? "–"} hint="on average" />
            </div>
            <div className="bg-card p-3">
              <Stat label="Last meal" value={habits.averageLastMeal ?? "–"} hint="on average" />
            </div>
            <div className="bg-card p-3">
              <Stat label="Eating window" value={habits.averageEatingWindowHours ?? "–"} unit="h" />
            </div>
            <div className="bg-card p-3">
              <Stat label="Late nights" value={habits.lateNightDays} unit="days" hint="last meal after 10pm" />
            </div>
          </div>
        </Section>
      )}

      <AddMeal
        open={adding}
        defaultDate={selected}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          void load();
        }}
      />
    </div>
  );
}

function AddMeal({ open, defaultDate, onClose, onSaved }: { open: boolean; defaultDate: string; onClose: () => void; onSaved: () => void }) {
  const { userId } = useApp();
  const [name, setName] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState(hhmm());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setNote("");
      setDate(defaultDate);
      setTime(hhmm());
      setError(null);
    }
  }, [open, defaultDate]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.addMeal(userId, { eatenAt: `${date}T${time}`, name: name.trim(), note: note.trim() || null, kcalMin: null, kcalMax: null, source: "manual" });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const quick = ["Nasi lemak", "Roti canai", "Nasi campur", "Char kuey teow", "Teh tarik", "Mee goreng"];

  return (
    <Sheet open={open} onClose={onClose} title="Log a meal">
      <div className="space-y-6 pb-2">
        <div>
          <Field label="What did you eat?" placeholder="Nasi lemak ayam goreng" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quick.map((q) => (
              <button key={q} onClick={() => setName(q)} className="border border-border px-2 py-1 text-xs hover:border-foreground">
                {q}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-5">
          <Field label="Date" type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} />
          <Field label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <Field label="Note (optional)" placeholder="With family, extra sambal" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        {error && <Notice tone="error">{error}</Notice>}
        <Button block size="lg" disabled={!name.trim() || !date || !time} loading={saving} onClick={save}>
          Save meal
        </Button>
        <Eyebrow className="text-center">Tip: snap your plate for a calorie range</Eyebrow>
      </div>
    </Sheet>
  );
}
