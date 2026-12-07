import { useEffect, useRef, useState } from "react";
import { type FastingHours, type Gender, type WaistView, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { PuasaSettings } from "../components/PuasaSettings.tsx";
import { ReminderSettings } from "../components/ReminderSettings.tsx";
import { MoonIcon, RulerIcon, SunIcon } from "../components/icons.tsx";
import { Badge, Button, CheckRow, EmptyState, Eyebrow, Field, Notice, PageHeader, Section, Segmented, Sheet, Spinner, Stat } from "../components/ui.tsx";
import { isoDate, shortDate } from "../time.ts";
import { BMI_LABEL, RISK_LABEL } from "./labels.ts";

export function Me() {
  const { userId, profile, setProfile, theme, toggleTheme, signOut, navigate } = useApp();
  const [waist, setWaist] = useState<WaistView | null>(null);
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const { user, estimates, target } = profile;

  useEffect(() => {
    api.getWaist(userId).then(setWaist).catch(() => setWaist({ logs: [], startCm: null, latestCm: null, changeCm: null, estimatedWaistCm: null }));
  }, [userId]);

  const patch = async (fields: Parameters<typeof api.updateProfile>[1]) => setProfile(await api.updateProfile(userId, fields));

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Your profile"
        title={user.name}
        action={
          <button onClick={toggleTheme} aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"} className="flex size-11 items-center justify-center hover:bg-foreground/8">
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        }
      />

      {/* waist tracker: the headline of this page */}
      <Section
        title="Waist"
        action={
          <button onClick={() => setLogging(true)} className="text-[13px] font-medium underline underline-offset-4">
            + Log reading
          </button>
        }
      >
        {!waist ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : waist.logs.length === 0 ? (
          <EmptyState
            title="Measure your waist"
            body={`Wrap a tape around your middle, level with your belly button. ILMU estimated ${waist.estimatedWaistCm ?? "–"} cm to start.`}
            action={
              <Button size="sm" onClick={() => setLogging(true)}>
                <RulerIcon size={16} /> Log first reading
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-4 py-2">
              <Stat label="Latest" value={waist.latestCm} unit="cm" />
              <Stat label="Started" value={waist.startCm} unit="cm" />
              <Stat
                label="Change"
                value={waist.changeCm === null ? "–" : `${waist.changeCm > 0 ? "+" : waist.changeCm < 0 ? "−" : ""}${Math.abs(waist.changeCm)}`}
                unit="cm"
                hint={waist.changeCm !== null && waist.changeCm < 0 ? "Going the right way" : undefined}
              />
            </div>
            <WaistChart logs={waist.logs} cutoff={estimates?.abdominalObesityCutoffCm ?? null} />
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-[13px] font-medium text-muted-foreground">All readings</summary>
              <table className="mt-2 w-full font-mono text-sm tabular">
                <tbody>
                  {[...waist.logs].reverse().map((l) => (
                    <tr key={l.measuredOn} className="border-b border-border">
                      <td className="py-1.5">{shortDate(l.measuredOn)}</td>
                      <td className="py-1.5 text-right">{l.waistCm} cm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </Section>

      {estimates && (
        <Section className="mt-8" title="Body estimates">
          <p className="font-serif text-xl leading-snug">{estimates.bodyShapeLabel}.</p>
          <div className="mt-3 grid grid-cols-2 gap-px border border-border bg-border">
            <div className="bg-card p-3">
              <Stat label="BMI" value={estimates.bmi} hint={BMI_LABEL[estimates.bmiCategory]} />
            </div>
            <div className="bg-card p-3">
              <Stat label="Body fat" value={estimates.bodyFatPercent} unit="%" hint="estimated" />
            </div>
            <div className="bg-card p-3">
              <Stat label="Waist ÷ height" value={estimates.waistToHeightRatio} hint={RISK_LABEL[estimates.waistRisk]} />
            </div>
            <div className="bg-card p-3">
              <Stat label="Healthy weight" value={`${Math.round(estimates.healthyWeightKg.min)}–${Math.round(estimates.healthyWeightKg.max)}`} unit="kg" />
            </div>
          </div>
          {target && (
            <div className="mt-3 flex items-center justify-between border border-foreground p-3">
              <div>
                <Eyebrow>Target</Eyebrow>
                <p className="mt-1 font-mono text-lg tabular">
                  {user.weightKg} → {user.targetWeightKg} kg
                </p>
              </div>
              {target.weeksAtHalfKgPerWeek && <Badge>~{target.weeksAtHalfKgPerWeek} weeks at 0.5 kg/wk</Badge>}
            </div>
          )}
          {target?.warning && (
            <div className="mt-3">
              <Notice tone="warn">{target.warning}</Notice>
            </div>
          )}
          <Button variant="outline" block className="mt-3" onClick={() => setEditing(true)}>
            Update my details
          </Button>
        </Section>
      )}

      <ReminderSettings />

      <Section className="mt-8" title="Goals">
        <div className="space-y-2">
          <CheckRow checked locked title="Being healthy" />
          <CheckRow checked={user.eatHealthy} onChange={(v) => void patch({ eatHealthy: v })} title="Eat healthy" />
          <CheckRow checked={user.malaysianFood} onChange={(v) => void patch({ malaysianFood: v })} title="Malaysian food" />
        </div>
        {profile.foodSuggestion && (
          <div className="mt-3">
            <Notice>{profile.foodSuggestion.message}</Notice>
          </div>
        )}
      </Section>

      <Section className="mt-8" title="Fasting">
        <div className="mb-3">
          <PuasaSettings />
        </div>
        <Segmented<FastingHours>
          label="Fasting hours"
          value={user.fastingHours}
          onChange={(v) => void patch({ fastingHours: v })}
          options={[
            { value: 12, label: "12:12" },
            { value: 14, label: "14:10" },
            { value: 16, label: "16:8" },
          ]}
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => navigate({ screen: "routine" })}>
            My routine
          </Button>
          <Button variant="outline" onClick={() => navigate({ screen: "kept" })}>
            Meals to keep
          </Button>
        </div>
      </Section>

      <Section className="mt-8" title="About">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Bila-Bila Makan is a lifestyle planning tool, not a medical device, and does not give medical advice. Body shape and waist
          figures are estimates from the details you enter. Calorie ranges are estimates from a photo. Fasting is not suitable for
          everyone: speak to a doctor first if you are pregnant or breastfeeding, under 18, have diabetes or another condition, take
          regular medication, or have a history of disordered eating.
        </p>
        <p className="mt-3 text-xs font-medium text-muted-foreground">Powered by ILMU · glm-5.3 · vision-v1.3 · asr-v4.2</p>
        {confirmReset ? (
          <div className="mt-4 flex gap-2">
            <Button variant="destructive" className="flex-1" onClick={signOut}>
              Yes, start over
            </Button>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="ghost" block className="mt-4 text-destructive" onClick={() => setConfirmReset(true)}>
            Start over on this device
          </Button>
        )}
      </Section>

      <LogWaist open={logging} onClose={() => setLogging(false)} onSaved={(w) => { setWaist(w); setLogging(false); }} />
      <EditProfile open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}

/** Waist over time. One series, so no legend; a dashed reference marks the abdominal-obesity cutoff. */
function WaistChart({ logs, cutoff }: { logs: WaistView["logs"]; cutoff: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = 350;
  const H = 170;
  const pad = { l: 34, r: 10, t: 12, b: 24 };

  const values = logs.map((l) => l.waistCm);
  const lo = Math.floor(Math.min(...values, cutoff ?? Infinity) - 2);
  const hi = Math.ceil(Math.max(...values, cutoff ?? -Infinity) + 2);
  const t0 = new Date(logs[0].measuredOn).getTime();
  const t1 = new Date(logs[logs.length - 1].measuredOn).getTime();
  const span = Math.max(t1 - t0, 1);
  const x = (date: string) => (logs.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + ((new Date(date).getTime() - t0) / span) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const points = logs.map((l) => [x(l.measuredOn), y(l.waistCm)] as const);
  const ticks = Array.from({ length: 4 }, (_, i) => Math.round(lo + ((hi - lo) * i) / 3));

  const onMove = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach(([pxi], i) => Math.abs(pxi - px) < Math.abs(points[best][0] - px) && (best = i));
    setHover(best);
  };

  const h = hover !== null ? logs[hover] : null;

  return (
    <div className="relative mt-2">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Waist readings from ${logs[0].waistCm} to ${logs[logs.length - 1].waistCm} cm`}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
            <text x={pad.l - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
              {t}
            </text>
          </g>
        ))}
        {cutoff !== null && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(cutoff)} y2={y(cutoff)} stroke="var(--muted-foreground)" strokeDasharray="4 3" strokeWidth="1" />
            <text x={W - pad.r} y={y(cutoff) - 4} textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
              {cutoff} cm guide
            </text>
          </g>
        )}
        <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--foreground)" strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && <line x1={points[hover][0]} x2={points[hover][0]} y1={pad.t} y2={H - pad.b} stroke="var(--foreground)" strokeOpacity="0.3" />}
        {points.map(([px, py], i) => (
          <circle key={i} cx={px} cy={py} r={hover === i ? 5 : 4} fill="var(--foreground)" stroke="var(--background)" strokeWidth="2" />
        ))}
        <text x={pad.l} y={H - 6} className="fill-muted-foreground font-mono text-[10px]">
          {shortDate(logs[0].measuredOn)}
        </text>
        {logs.length > 1 && (
          <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
            {shortDate(logs[logs.length - 1].measuredOn)}
          </text>
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 border border-foreground bg-popover px-2 py-1 font-mono text-xs whitespace-nowrap tabular"
          style={{ left: `${(points[hover][0] / W) * 100}%` }}
        >
          {shortDate(h.measuredOn)} · <strong>{h.waistCm} cm</strong>
        </div>
      )}
    </div>
  );
}

function LogWaist({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (w: WaistView) => void }) {
  const { userId } = useApp();
  const [cm, setCm] = useState("");
  const [date, setDate] = useState(isoDate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(cm);
  const valid = n >= 40 && n <= 200;

  useEffect(() => {
    if (open) {
      setCm("");
      setDate(isoDate());
      setError(null);
    }
  }, [open]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.logWaist(userId, n, date));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Log your waist">
      <div className="space-y-6 pb-2">
        <p className="text-sm text-muted-foreground">Measure at your belly button, standing relaxed, after breathing out. Same time of day each time works best.</p>
        <div className="grid grid-cols-2 gap-5">
          <Field label="Waist" type="number" inputMode="decimal" suffix="cm" placeholder="88" value={cm} onChange={(e) => setCm(e.target.value)} error={cm && !valid ? "40 to 200 cm" : null} />
          <Field label="Date" type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <Button block size="lg" disabled={!valid || !date} loading={saving} onClick={save}>
          Save reading
        </Button>
      </div>
    </Sheet>
  );
}

function EditProfile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { userId, profile, setProfile } = useApp();
  const u = profile.user;
  const [name, setName] = useState(u.name);
  const [height, setHeight] = useState(String(u.heightCm ?? ""));
  const [weight, setWeight] = useState(String(u.weightKg ?? ""));
  const [age, setAge] = useState(String(u.age ?? ""));
  const [gender, setGender] = useState<Gender | null>(u.gender);
  const [target, setTarget] = useState(String(u.targetWeightKg ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(u.name);
    setHeight(String(u.heightCm ?? ""));
    setWeight(String(u.weightKg ?? ""));
    setAge(String(u.age ?? ""));
    setGender(u.gender);
    setTarget(String(u.targetWeightKg ?? ""));
    setError(null);
  }, [open, u]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      setProfile(
        await api.updateProfile(userId, {
          name: name.trim(),
          heightCm: Number(height),
          weightKg: Number(weight),
          age: Number(age),
          gender,
          targetWeightKg: target ? Number(target) : null,
        }),
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Your details">
      <div className="space-y-6 pb-2">
        <Field label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-2 gap-5">
          <Field label="Height" suffix="cm" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
          <Field label="Weight" suffix="kg" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          <Field label="Age" suffix="yrs" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
          <Field label="Target" suffix="kg" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <Segmented
          label="Gender"
          value={gender}
          onChange={setGender}
          options={[
            { value: "female", label: "Female" },
            { value: "male", label: "Male" },
          ]}
        />
        {error && <Notice tone="error">{error}</Notice>}
        <Button block size="lg" loading={saving} disabled={!name.trim()} onClick={save}>
          Save
        </Button>
      </div>
    </Sheet>
  );
}

