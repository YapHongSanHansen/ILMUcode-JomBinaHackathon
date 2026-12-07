import { useState } from "react";
import { type FastingHours, type PlanDay, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { Badge, Button, EmptyState, Eyebrow, Notice, PageHeader, Section, Segmented, Spinner, Stat, cx } from "../components/ui.tsx";
import { isoDate, shortDate } from "../time.ts";
import { usePlan } from "./Today.tsx";
import { PuasaSettings } from "../components/PuasaSettings.tsx";
import { isPuasa } from "../lib/puasa.ts";

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/**
 * One day as a 24-hour bar: the filled part is the eating window, ticks mark the meals being kept.
 * A window that runs past midnight wraps to the start of the bar.
 */
export function DayTimeline({ day, className }: { day: PlanDay; className?: string }) {
  const start = toMin(day.eatStart);
  const end = start + day.eatingMinutes;
  const pct = (m: number) => `${(m / 1440) * 100}%`;
  const segments = end <= 1440 ? [[start, end]] : [[start, 1440], [0, end - 1440]];
  const nowMin = day.date === isoDate() ? new Date().getHours() * 60 + new Date().getMinutes() : null;

  return (
    <div className={cx("relative", className)}>
      <div className="relative h-6 bg-chart-3/12" role="img" aria-label={`Eat from ${day.eatStart} to ${day.eatEnd}`}>
        {segments.map(([a, b]) => (
          <span key={a} className="absolute inset-y-0 bg-chart-1/80" style={{ left: pct(a), width: pct(b - a) }} />
        ))}
        {day.keptMeals.map((meal) => (
          <span key={meal.label + meal.time} className="absolute inset-y-[-3px] w-[3px] -translate-x-1/2 bg-foreground" style={{ left: pct(toMin(meal.time)) }} title={meal.label} />
        ))}
        {nowMin !== null && <span className="absolute inset-y-[-5px] w-px bg-destructive" style={{ left: pct(nowMin) }} />}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular">
        {["00", "06", "12", "18", "24"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </div>
  );
}

export function Routine() {
  const { userId, back, navigate, profile, setProfile } = useApp();
  const { plan, state, error, reload, accept } = usePlan();
  const [hours, setHours] = useState<FastingHours>(profile.user.fastingHours);
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);

  const rebuild = async () => {
    setBuilding(true);
    setBuildError(null);
    try {
      accept(await api.buildPlan(userId, { fastingHours: hours }));
      if (hours !== profile.user.fastingHours) setProfile(await api.getProfile(userId));
    } catch (e) {
      setBuildError(e instanceof Error ? e.message : "Could not rebuild the routine.");
    } finally {
      setBuilding(false);
    }
  };

  const today = isoDate();

  return (
    <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar pb-10 animate-fade-in">
      <PageHeader eyebrow={isPuasa(plan) ? "Ramadan timetable" : "Your fasting routine"} title={isPuasa(plan) ? "Puasa week" : "The week ahead"} onBack={back} />

      <div className="px-5 pb-6">
        <PuasaSettings compact />
      </div>

      {!isPuasa(plan) && (
      <Section title="Routine">
        <Segmented
          label="Fasting hours"
          value={hours}
          onChange={setHours}
          options={[
            { value: 12, label: "12:12" },
            { value: 14, label: "14:10" },
            { value: 16, label: "16:8" },
          ]}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          {hours === 12 ? "Gentle start: an overnight fast." : hours === 14 ? "Balanced: most people settle here." : "Stronger: a short 8-hour window."}
        </p>
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={rebuild} loading={building}>
            {plan ? "Rebuild routine" : "Build routine"}
          </Button>
          <Button variant="outline" onClick={() => navigate({ screen: "kept" })}>
            Meals to keep
          </Button>
        </div>
        {buildError && (
          <div className="mt-3">
            <Notice tone="error">{buildError}</Notice>
          </div>
        )}
        {building && <p className="mt-2 text-xs text-muted-foreground">ILMU is writing you a note. This takes a few seconds.</p>}
      </Section>
      )}

      {state === "loading" && (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}
      {state === "error" && (
        <div className="px-5 pt-6">
          <EmptyState title="Can't load the routine" body={error ?? ""} action={<Button variant="outline" onClick={reload}>Try again</Button>} />
        </div>
      )}

      {plan && (
        <>
          <Section className="mt-8" title="Summary">
            <div className="grid grid-cols-3 gap-px border border-border bg-border">
              <div className="bg-card p-3">
                <Stat label="Avg fast" value={plan.plan.summary.averageFastHours ?? "–"} unit="h" />
              </div>
              <div className="bg-card p-3">
                {isPuasa(plan) ? (
                  <Stat label="Imsak" value={plan.plan.defaultWindow.end} hint="stop eating" />
                ) : (
                  <Stat label="On target" value={`${plan.plan.summary.daysOnTarget}/${plan.plan.summary.totalDays}`} unit="days" />
                )}
              </div>
              <div className="bg-card p-3">
                {isPuasa(plan) ? (
                  <Stat label="Berbuka" value={plan.plan.defaultWindow.start} hint="maghrib" />
                ) : (
                  <Stat label="Usual" value={plan.plan.defaultWindow.start} hint={`to ${plan.plan.defaultWindow.end}`} />
                )}
              </div>
            </div>
            <div className="mt-3 flex gap-4 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="size-2.5 bg-chart-1/80" /> Eat</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 bg-chart-3/25" /> Fast</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-[3px] bg-foreground" /> {isPuasa(plan) ? "Berbuka · sahur" : "Kept meal"}</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-px bg-destructive" /> Now</span>
            </div>
          </Section>

          <Section className="mt-8" title="Day by day">
            <ol className="divide-y divide-border">
              {plan.plan.days.map((day) => (
                <li key={day.date} className={cx("py-4", day.date === today && "-mx-5 bg-card px-5")}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif text-xl">{day.weekday}</span>
                      <Eyebrow>{shortDate(day.date)}</Eyebrow>
                      {day.date === today && <Badge tone="solid">Today</Badge>}
                    </div>
                    <span className="font-mono text-sm tabular">
                      {day.eatStart}–{day.eatEnd}
                      {day.eatEndsNextDay && <sup className="ml-0.5 text-muted-foreground">+1</sup>}
                    </span>
                  </div>
                  <DayTimeline day={day} className="mt-2.5" />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {day.status !== "standard" && <Badge tone="info"><span className="capitalize">{day.status}</span></Badge>}
                    {day.shortFast && <Badge tone="warn">Short fast</Badge>}
                    {day.fastHoursBefore !== null && <Badge>{day.fastHoursBefore}h fast before</Badge>}
                    {day.keptMeals.map((m) => (
                      <Badge key={m.label + m.time} tone="solid">
                        ♥ {m.label} {m.time}
                      </Badge>
                    ))}
                  </div>
                  {day.notes.map((note) => (
                    <p key={note} className="mt-1.5 text-sm text-muted-foreground">
                      {note}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          </Section>

          {plan.coachNote && (
            <Section className="mt-6" title="ILMU's note">
              <p className="font-serif text-lg leading-snug whitespace-pre-line">{plan.coachNote}</p>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
