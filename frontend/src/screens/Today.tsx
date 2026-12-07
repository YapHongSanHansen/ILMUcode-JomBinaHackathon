import { useCallback, useEffect, useState } from "react";
import { ApiError, type Habits, type Meal, type PlanView, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { MealRail } from "../components/MealCards.tsx";
import { BellIcon, CameraIcon, ChatIcon, CheckIcon, ChevronIcon, HeartIcon, SparkIcon } from "../components/icons.tsx";
import { Badge, Button, EmptyState, Eyebrow, Notice, Section, Spinner, cx } from "../components/ui.tsx";
import { checkIn } from "../lib/insights.ts";
import { suggest } from "../lib/meals.ts";
import { getFirstMeal } from "../lib/plate.ts";
import { isPuasa } from "../lib/puasa.ts";
import { loadSchedule } from "../lib/schedule.ts";
import { REMINDER_LABELS, loadPrefs, remindersFor } from "../lib/reminders.ts";
import { addDays, clock, duration, greeting, isoDate, longDate } from "../time.ts";
import { phaseFromPlan } from "./Eat.tsx";
import { DayTimeline } from "./Routine.tsx";

export function usePlan() {
  const { userId } = useApp();
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPlan(await loadSchedule(userId));
      setFetchedAt(Date.now());
      setState("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setState("none");
      else {
        setError(e instanceof Error ? e.message : "Could not load your routine.");
        setState("error");
      }
    }
  }, [userId]);

  useEffect(() => {
    void load();
    // Puasa mode toggles and routine rebuilds both announce themselves with this event.
    const onChange = () => void load();
    window.addEventListener("bbm:plan", onChange);
    return () => window.removeEventListener("bbm:plan", onChange);
  }, [load]);

  const accept = (next: PlanView) => {
    setPlan(next);
    setFetchedAt(Date.now());
    setState("ready");
  };

  return { plan, fetchedAt, state, error, reload: load, accept };
}

export function Today() {
  const { profile, navigate, userId, askIlmu } = useApp();
  const { plan, fetchedAt, state, error, reload, accept } = usePlan();
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [week, setWeek] = useState<{ meals: Meal[]; habits: Habits } | null>(null);
  const eligibility = profile.fasting;
  const name = profile.user.name;

  useEffect(() => {
    api
      .listMeals(userId)
      .then((r) => setWeek({ meals: r.meals, habits: r.habits }))
      .catch(() => setWeek({ meals: [], habits: null as unknown as Habits }));
  }, [userId]);

  const build = async () => {
    setBuilding(true);
    setBuildError(null);
    try {
      accept(await api.buildPlan(userId));
    } catch (e) {
      setBuildError(e instanceof Error ? e.message : "Could not build your routine.");
    } finally {
      setBuilding(false);
    }
  };

  const today = isoDate();
  const todayIndex = plan?.plan.days.findIndex((d) => d.date === today) ?? -1;
  const todayPlan = todayIndex >= 0 ? plan!.plan.days[todayIndex] : null;
  const phase = phaseFromPlan(plan);
  const suggestions = suggest(phase, { eatHealthy: profile.user.eatHealthy, malaysianFood: profile.user.malaysianFood }, 6);
  const insight = week ? checkIn(week.meals, week.habits, plan, name) : null;
  const prefs = loadPrefs();

  return (
    <div className="pb-10">
      <header className="flex items-start justify-between gap-3 px-5 pt-6 pb-3">
        <div className="animate-rise">
          <Eyebrow>
            {isPuasa(plan) && <span className="mr-2 bg-chart-5 px-1.5 py-0.5 text-white">Puasa</span>}
            {longDate(today)}
          </Eyebrow>
          <h1 className="mt-2 font-serif text-[34px] leading-[1.05] tracking-tight">
            {greeting()},
            <br />
            {name}.
          </h1>
        </div>
        <button
          onClick={() => navigate({ tab: "me" })}
          aria-label={prefs.enabled ? "Reminders on" : "Turn on reminders"}
          className="pressable relative mt-1 flex size-11 items-center justify-center border border-border hover:border-foreground"
        >
          <BellIcon size={20} className={prefs.enabled ? "origin-top animate-[bell_2.4s_ease-in-out_1]" : "opacity-60"} />
          {prefs.enabled && <span className="absolute top-2 right-2 size-2 bg-chart-3" />}
        </button>
      </header>

      <div className="px-5 pt-2">
        {eligibility && !eligibility.eligible && !isPuasa(plan) ? (
          <Notice tone="warn">{eligibility.reason}</Notice>
        ) : state === "loading" ? (
          <div className="flex h-72 items-center justify-center">
            <Spinner />
          </div>
        ) : state === "error" ? (
          <EmptyState title="Can't load your routine" body={error ?? ""} action={<Button variant="outline" onClick={reload}>Try again</Button>} />
        ) : state === "none" || !plan ? (
          <EmptyState
            title="No routine yet"
            body="ILMU will build a fasting routine around the meals you want to keep. Add those first, or start with a standard routine."
            action={
              <div className="flex flex-col gap-2">
                <Button onClick={build} loading={building}>
                  Build my routine
                </Button>
                <Button variant="ghost" onClick={() => navigate({ screen: "kept" })}>
                  Add meals to keep first
                </Button>
                {buildError && <Notice tone="error">{buildError}</Notice>}
              </div>
            }
          />
        ) : (
          <NowDial plan={plan} fetchedAt={fetchedAt} onExpired={reload} />
        )}
      </div>

      {plan && <FirstMealCard plan={plan} />}

      <Section
        className="mt-8"
        title={phase.label}
        action={
          <button className="text-[13px] font-medium underline underline-offset-4" onClick={() => navigate({ screen: "eat" })}>
            See all
          </button>
        }
      >
        <p className="-mt-0.5 mb-3 text-sm text-muted-foreground">{phase.hint}</p>
        <MealRail items={suggestions} />
      </Section>

      {insight && (
        <Section className="mt-8" title="ILMU check-in">
          <div className="border border-foreground bg-card p-4 animate-rise">
            <div className="flex items-start justify-between gap-3">
              <p className="font-serif text-[22px] leading-tight">{insight.headline}</p>
              {insight.streak > 0 && (
                <span className="shrink-0 text-center">
                  <span className="block font-mono text-2xl leading-none tabular">{insight.streak}</span>
                  <span className="text-[11px] font-medium text-muted-foreground">day streak</span>
                </span>
              )}
            </div>
            {insight.inWindow + insight.outside > 0 && (
              <div className="mt-3">
                <div className="flex h-2 gap-0.5">
                  <span className="bg-chart-1 animate-fill-bar origin-left" style={{ flex: insight.inWindow }} />
                  {insight.outside > 0 && <span className="bg-chart-3 animate-fill-bar origin-left [animation-delay:200ms]" style={{ flex: insight.outside }} />}
                </div>
                <div className="mt-1 flex justify-between text-xs font-medium text-muted-foreground">
                  <span>{insight.inWindow} in window</span>
                  {insight.outside > 0 && <span>{insight.outside} outside</span>}
                </div>
              </div>
            )}
            <ul className="mt-3 space-y-2 stagger">
              {insight.lines.map((line, i) => (
                <li key={line.text} className="flex gap-2.5 text-sm leading-snug" style={{ "--i": i } as React.CSSProperties}>
                  <span
                    className={cx(
                      "mt-1.5 size-1.5 shrink-0",
                      line.tone === "good" ? "bg-chart-1" : line.tone === "watch" ? "bg-chart-3" : "bg-chart-2",
                    )}
                  />
                  {line.text}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate({ tab: "log" })}>
                Log a meal
              </Button>
              <Button size="sm" variant="ghost" onClick={() => askIlmu("How has my eating been this week, and what's one thing I should change?")}>
                <ChatIcon size={15} /> Ask ILMU how I'm doing
              </Button>
            </div>
          </div>
        </Section>
      )}

      {plan && todayPlan && (
        <Section
          className="mt-8"
          title={isPuasa(plan) ? "Tonight · berbuka to imsak" : "Today's window"}
          action={
            isPuasa(plan) ? (
              <Badge tone="fast">{todayPlan.fastHoursBefore}h puasa</Badge>
            ) : (
              <Badge tone={todayPlan.shortFast ? "warn" : "neutral"}>{todayPlan.shortFast ? "Short fast" : todayPlan.status[0].toUpperCase() + todayPlan.status.slice(1)}</Badge>
            )
          }
        >
          <div className="flex items-baseline justify-between">
            <p className="font-mono text-2xl tabular">
              {clock(todayPlan.eatStart)} <span className="text-muted-foreground">→</span> {clock(todayPlan.eatEnd)}
            </p>
            <p className="font-mono text-xs text-muted-foreground">{todayPlan.eatingHours}h open</p>
          </div>
          <DayTimeline day={todayPlan} className="mt-3" />
          {todayPlan.keptMeals.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {todayPlan.keptMeals.map((m) => (
                <Badge key={m.label + m.time} tone="solid">
                  ♥ {m.label} · {clock(m.time)}
                </Badge>
              ))}
            </div>
          )}
          {todayPlan.notes.map((note) => (
            <p key={note} className="mt-2 text-sm text-muted-foreground">
              {note}
            </p>
          ))}
        </Section>
      )}

      {plan && <UpcomingReminders plan={plan} />}

      {plan?.coachNote && (
        <Section className="mt-8" title="ILMU says">
          <div className="relative border border-foreground bg-card p-4">
            <SparkIcon size={18} className="absolute top-4 right-4 text-muted-foreground animate-spin-slow" />
            <p className="pr-6 font-serif text-[19px] leading-snug whitespace-pre-line">{plan.coachNote}</p>
            <button onClick={() => navigate({ tab: "chat" })} className="mt-3 text-[13px] font-medium underline underline-offset-4">
              Reply to ILMU
            </button>
          </div>
        </Section>
      )}

      {plan && (
        <Section className="mt-8" title="Coming up" action={<button className="text-[13px] font-medium underline underline-offset-4" onClick={() => navigate({ screen: "routine" })}>Full routine</button>}>
          <ul className="divide-y divide-border">
            {plan.plan.days.slice(Math.max(todayIndex + 1, 0), Math.max(todayIndex + 1, 0) + 3).map((day) => (
              <li key={day.date} className="flex items-center justify-between py-2.5">
                <span>
                  <span className="font-medium">{day.weekday}</span>
                  {day.keptMeals.length > 0 && <span className="ml-2 text-xs text-muted-foreground">♥ {day.keptMeals.map((m) => m.label).join(", ")}</span>}
                </span>
                <span className="font-mono text-sm tabular">
                  {day.eatStart}–{day.eatEnd}
                </span>
              </li>
            ))}
          </ul>
          <Button variant="outline" block className="mt-3" onClick={() => navigate({ screen: "kept" })}>
            <HeartIcon size={16} /> Meals to keep
          </Button>
        </Section>
      )}
    </div>
  );
}

/** The day's first-meal check: a nudge to photograph the plate that breaks the fast. */
function FirstMealCard({ plan }: { plan: PlanView }) {
  const { navigate, askIlmu } = useApp();
  const puasa = isPuasa(plan);
  const mealName = puasa ? "berbuka" : "first meal";
  const record = getFirstMeal();
  const today = plan.plan.days.find((d) => d.date === isoDate());
  if (!today) return null;
  // Only ask while the first meal is still ahead: within three hours of the window opening.
  const sinceOpen = plan.now.state === "eating" ? today.eatingMinutes - plan.now.minutesRemaining : null;
  const opened = sinceOpen !== null && sinceOpen < 180;
  const nextOpen = plan.now.state === "fasting" ? plan.now.until.time : (plan.plan.days.find((d) => d.date > today.date) ?? today).eatStart;

  if (record) {
    return (
      <div className="mx-5 mt-6 flex items-center gap-3 border border-border bg-card p-3 animate-rise">
        <span className="flex size-10 shrink-0 items-center justify-center bg-chart-1 text-white animate-pop">
          <CheckIcon size={20} strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <Eyebrow>{puasa ? "Berbuka plate checked" : "First meal checked"}</Eyebrow>
          <p className="truncate text-sm font-medium">
            {record.dishName} · {record.headline}
          </p>
        </div>
        <button
          onClick={() => askIlmu(`My first meal today was ${record.dishName} (${record.kcalMin}-${record.kcalMax} kcal). What should my next meal be?`)}
          className="pressable shrink-0 text-xs font-medium underline underline-offset-4"
        >
          Next meal?
        </button>
      </div>
    );
  }

  if (!opened) {
    return (
      <div className="mx-5 mt-6 flex items-center gap-3 border border-dashed border-border p-3 animate-rise">
        <CameraIcon size={20} className="shrink-0 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          {puasa ? "At berbuka" : "When your window opens"} at <span className="font-medium text-foreground">{clock(nextOpen)}</span>, snap your {mealName} and ILMU
          will check it has enough protein.
        </p>
      </div>
    );
  }

  return (
    <button
      onClick={() => navigate({ screen: "snap", firstMeal: true })}
      className="pressable group relative mx-5 mt-6 flex w-[calc(100%-2.5rem)] items-center gap-4 overflow-hidden bg-primary p-4 text-left text-primary-foreground animate-rise"
    >
      <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-primary-foreground/10 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
      <span className="relative flex size-12 shrink-0 items-center justify-center">
        <span className="absolute inset-0 border border-primary-foreground/50 animate-ripple" />
        <CameraIcon size={24} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="text-xs font-medium text-primary-foreground/70">{puasa ? "Tonight's berbuka" : "Today's first meal"}</span>
        <span className="mt-0.5 block font-serif text-xl leading-tight">{puasa ? "Snap your berbuka plate" : "Snap it before you eat"}</span>
        <span className="mt-0.5 block text-xs text-primary-foreground/75">ILMU checks protein and balance, then suggests what to add.</span>
      </span>
      <ChevronIcon size={18} className="relative shrink-0 transition-transform group-hover:translate-x-1" />
    </button>
  );
}

function UpcomingReminders({ plan }: { plan: PlanView }) {
  const { profile, navigate } = useApp();
  const prefs = loadPrefs();
  const now = Date.now();
  const tomorrow = addDays(isoDate(), 1);
  const upcoming = remindersFor(plan, profile.user.name)
    .filter((r) => r.at.getTime() > now && (!prefs.enabled || prefs[r.kind]))
    .slice(0, 4);
  if (upcoming.length === 0) return null;

  return (
    <Section
      className="mt-8"
      title="ILMU will remind you"
      action={
        <button className="text-[13px] font-medium underline underline-offset-4" onClick={() => navigate({ tab: "me" })}>
          {prefs.enabled ? "Settings" : "Turn on"}
        </button>
      }
    >
      <ol className={cx("relative ml-1 border-l border-border pl-4", !prefs.enabled && "opacity-50")}>
        {upcoming.map((r, i) => {
          const time = `${String(r.at.getHours()).padStart(2, "0")}:${String(r.at.getMinutes()).padStart(2, "0")}`;
          return (
            <li key={r.id} className="relative py-2 animate-rise" style={{ animationDelay: `${i * 70}ms` }}>
              <span className={cx("absolute top-3.5 -left-[21px] size-2.5 border border-foreground", i === 0 ? "bg-foreground" : "bg-background")} />
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{REMINDER_LABELS[r.kind].title}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular">
                  {isoDate(r.at) === tomorrow ? "Tmr " : ""}
                  {clock(time)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{r.title}</p>
            </li>
          );
        })}
      </ol>
      {!prefs.enabled && (
        <Button size="sm" variant="outline" className="mt-2" onClick={() => navigate({ tab: "me" })}>
          <BellIcon size={15} /> Turn on reminders
        </Button>
      )}
    </Section>
  );
}

/** The headline: are you eating or fasting, and for how much longer. Ticks every 30 seconds. */
function NowDial({ plan, fetchedAt, onExpired }: { plan: PlanView; fetchedAt: number; onExpired: () => void }) {
  const { navigate } = useApp();
  const [now, setNow] = useState(Date.now());
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    // Draw the arc in from zero on first paint.
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
    };
  }, []);

  const moment = plan.now;
  const elapsed = (now - fetchedAt) / 60_000;
  const remaining = moment.state === "outside_plan" ? 0 : moment.minutesRemaining - elapsed;

  useEffect(() => {
    if (moment.state !== "outside_plan" && remaining <= 0) onExpired();
  }, [remaining, moment.state, onExpired]);

  if (moment.state === "outside_plan") {
    return (
      <div className="border border-border bg-card py-8 text-center">
        <p className="font-serif text-2xl">Your routine has ended</p>
        <p className="mt-1 text-sm text-muted-foreground">Build a fresh week from the Full routine page.</p>
        <Button className="mt-4" variant="outline" onClick={() => navigate({ screen: "routine" })}>
          Open routine
        </Button>
      </div>
    );
  }

  const eating = moment.state === "eating";
  const puasa = isPuasa(plan);
  const day = plan.plan.days.find((d) => d.date === isoDate()) ?? plan.plan.days[0];
  const total = eating
    ? day.eatingMinutes
    : puasa
      ? Math.max((day.fastHoursBefore ?? 13) * 60, moment.minutesRemaining)
      : Math.max(plan.plan.fastingHours * 60, moment.minutesRemaining);
  const progress = drawn ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

  // Arc radius leaves room for the head dot and its pulse inside the 260 box: 112 + 9 * 1.6 < 130.
  const r = 112;
  const c = 2 * Math.PI * r;
  const color = eating ? "var(--chart-1)" : "var(--chart-3)";

  return (
    <div className="relative mx-auto flex aspect-square w-full max-w-[300px] items-center justify-center">
      {/* Slow-turning tick ring. Only this layer is clipped: a rotating square box would otherwise widen the page. */}
      <div className="absolute inset-0 overflow-hidden rounded-full">
      <svg viewBox="0 0 260 260" className="absolute inset-0 size-full animate-spin-slow" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * 2 * Math.PI;
          const long = i % 5 === 0;
          return (
            <line
              key={i}
              x1={130 + Math.cos(a) * 102}
              y1={130 + Math.sin(a) * 102}
              x2={130 + Math.cos(a) * (long ? 95 : 99)}
              y2={130 + Math.sin(a) * (long ? 95 : 99)}
              stroke="var(--muted-foreground)"
              strokeWidth="1"
              opacity={long ? 0.7 : 0.3}
            />
          );
        })}
      </svg>
      </div>
      <svg viewBox="0 0 260 260" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <g className="-rotate-90 origin-center">
          <circle cx="130" cy="130" r={r} fill="none" stroke="var(--border)" strokeWidth="10" />
          <circle
            cx="130"
            cy="130"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeDasharray={`${c * progress} ${c}`}
            style={{ transition: "stroke-dasharray 1.4s cubic-bezier(0.2, 0.9, 0.3, 1)" }}
          />
        </g>
        {/* Arc head: sits at 12 o'clock and rotates about the centre with the same timing as the arc,
            so it travels along the ring instead of cutting across it. */}
        <g
          style={{
            transformBox: "view-box",
            transformOrigin: "130px 130px",
            transform: `rotate(${progress * 360}deg)`,
            transition: "transform 1.4s cubic-bezier(0.2, 0.9, 0.3, 1)",
          }}
        >
          <circle cx="130" cy={130 - r} r="9" fill={color} opacity="0.3" className="origin-center animate-[ripple-sm_2.2s_cubic-bezier(0.2,0.6,0.3,1)_infinite] [transform-box:fill-box]" />
          <circle cx="130" cy={130 - r} r="7" fill={color} stroke="var(--background)" strokeWidth="3" />
        </g>
      </svg>
      <div className="relative text-center">
        <span
          className={cx(
            "inline-flex items-center gap-1.5 px-2 py-0.5 text-[13px] font-medium",
            eating ? "bg-chart-1/15 text-chart-1" : "bg-chart-3/15 text-chart-3",
          )}
        >
          <span className="size-1.5 animate-blink" style={{ background: color }} />
          {puasa ? (eating ? "Sahur & berbuka" : "Puasa") : eating ? "Eating window" : "Fasting"}
        </span>
        <p key={Math.floor(remaining)} className="mt-4 font-mono text-[42px] leading-none tracking-tight tabular animate-fade-in" aria-live="polite">
          {duration(remaining)}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          {puasa ? (eating ? "until imsak at" : "until berbuka at") : eating ? "until you close at" : "until you can eat at"} <span className="font-medium text-foreground">{clock(moment.until.time)}</span>
        </p>
        <button
          onClick={() => navigate({ screen: "routine" })}
          className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted-foreground hover:text-foreground"
        >
          {puasa ? `Puasa · ${plan.zone.name}` : `${plan.plan.fastingHours}:${24 - plan.plan.fastingHours} routine`} <ChevronIcon size={12} />
        </button>
      </div>
    </div>
  );
}
