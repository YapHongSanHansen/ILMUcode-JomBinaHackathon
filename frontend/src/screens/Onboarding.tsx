import { useEffect, useState } from "react";
import { type Gender, type Profile, api } from "../api.ts";
import { FoodIcon } from "../components/FoodIcon.tsx";
import { BackIcon } from "../components/icons.tsx";
import { Button, CheckRow, Eyebrow, Field, IconButton, Notice, Segmented, Stat, cx } from "../components/ui.tsx";
import { BMI_LABEL, RISK_LABEL } from "./labels.ts";

const STEPS = 4;

export function Onboarding({ onDone }: { onDone: (profile: Profile) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [eatHealthy, setEatHealthy] = useState(false);
  const [malaysianFood, setMalaysianFood] = useState(true);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [target, setTarget] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const body = { heightCm: Number(height), weightKg: Number(weight), age: Number(age) };
  const bodyErrors = {
    height: height && (body.heightCm < 100 || body.heightCm > 250) ? "Between 100 and 250 cm" : null,
    weight: weight && (body.weightKg < 25 || body.weightKg > 300) ? "Between 25 and 300 kg" : null,
    age: age && (!Number.isInteger(body.age) || body.age < 13 || body.age > 100) ? "Between 13 and 100" : null,
  };
  const bodyValid = height && weight && age && gender && !bodyErrors.height && !bodyErrors.weight && !bodyErrors.age;

  const saveBody = () =>
    run(async () => {
      const fields = { name: name.trim(), eatHealthy, malaysianFood, ...body, gender };
      const next = profile ? await api.updateProfile(profile.user.id, fields) : await api.createUser(fields);
      setProfile(next);
      setStep(3);
    });

  const targetKg = Number(target);
  const saveTarget = () =>
    run(async () => {
      if (!profile) return;
      onDone(await api.updateProfile(profile.user.id, { targetWeightKg: target ? targetKg : null }));
    });

  if (step === 0) return <Welcome onStart={() => setStep(1)} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 px-2 pt-2">
        <IconButton label="Back" onClick={() => setStep((s) => s - 1)}>
          <BackIcon />
        </IconButton>
        <div className="flex flex-1 gap-1 pr-4" aria-label={`Step ${step} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={cx("h-1 flex-1 transition-colors", i < step ? "bg-foreground" : "bg-border")} />
          ))}
        </div>
      </div>

      <div key={step} className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar px-5 pt-4 pb-6 animate-rise">
        {step === 1 && (
          <>
            <Eyebrow>Step 1 · Your goals</Eyebrow>
            <h1 className="mt-2 font-serif text-[34px] leading-[1.05]">What matters to you?</h1>
            <div className="mt-6 space-y-2">
              <CheckRow checked locked title="Being healthy" description="The reason we're here. A healthier waistline over time." />
              <CheckRow checked={eatHealthy} onChange={setEatHealthy} title="Eat healthy" description="Lean towards balanced plates." />
              <CheckRow checked={malaysianFood} onChange={setMalaysianFood} title="Malaysian food" description="Keep nasi lemak, roti canai and the rest." />
            </div>
            {eatHealthy && malaysianFood && (
              <div className="mt-4 animate-rise">
                <Notice>
                  <span className="font-serif text-lg">Try nasi campur</span> (mixed rice, 杂饭). You pick the balance: two vegetables, one
                  protein and a smaller scoop of rice.
                </Notice>
              </div>
            )}
            <Field
              className="mt-8"
              label="What should ILMU call you?"
              placeholder="Your name"
              value={name}
              maxLength={40}
              autoComplete="given-name"
              onChange={(e) => setName(e.target.value)}
            />
          </>
        )}

        {step === 2 && (
          <>
            <Eyebrow>Step 2 · About you</Eyebrow>
            <h1 className="mt-2 font-serif text-[34px] leading-[1.05]">Hi {name.trim()}. A little about you.</h1>
            <p className="mt-2 text-sm text-muted-foreground">ILMU uses these to estimate your starting point and shape your routine.</p>
            <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-6">
              <Field label="Height" suffix="cm" inputMode="decimal" placeholder="165" value={height} error={bodyErrors.height} onChange={(e) => setHeight(e.target.value)} />
              <Field label="Weight" suffix="kg" inputMode="decimal" placeholder="70" value={weight} error={bodyErrors.weight} onChange={(e) => setWeight(e.target.value)} />
              <Field label="Age" suffix="yrs" inputMode="numeric" placeholder="30" value={age} error={bodyErrors.age} onChange={(e) => setAge(e.target.value)} />
            </div>
            <div className="mt-6">
              <Eyebrow className="mb-1.5">Gender</Eyebrow>
              <Segmented
                label="Gender"
                value={gender}
                onChange={setGender}
                options={[
                  { value: "female", label: "Female" },
                  { value: "male", label: "Male" },
                ]}
              />
            </div>
          </>
        )}

        {step === 3 && profile?.estimates && (
          <>
            <Eyebrow>Step 3 · Your starting point</Eyebrow>
            <h1 className="mt-2 font-serif text-[34px] leading-[1.05]">{profile.estimates.bodyShapeLabel}.</h1>
            <div className="mt-6 grid grid-cols-2 gap-px border border-border bg-border">
              {[
                <Stat key="w" label="Est. waist" value={profile.estimates.estimatedWaistCm} unit="cm" hint={RISK_LABEL[profile.estimates.waistRisk]} />,
                <Stat key="b" label="BMI" value={profile.estimates.bmi} hint={BMI_LABEL[profile.estimates.bmiCategory]} />,
                <Stat key="f" label="Body fat" value={profile.estimates.bodyFatPercent} unit="%" />,
                <Stat
                  key="h"
                  label="Healthy weight"
                  value={`${Math.round(profile.estimates.healthyWeightKg.min)}–${Math.round(profile.estimates.healthyWeightKg.max)}`}
                  unit="kg"
                />,
              ].map((stat, i) => (
                <div key={i} className="bg-card p-4">
                  {stat}
                </div>
              ))}
            </div>
            {profile.estimates.abdominalObesityLikely && (
              <div className="mt-4">
                <Notice tone="warn">
                  Your estimated waist is above the {profile.estimates.abdominalObesityCutoffCm} cm guide for abdominal obesity. That's exactly
                  what ILMU is here to help with.
                </Notice>
              </div>
            )}
            {profile.fasting && !profile.fasting.eligible && (
              <div className="mt-4">
                <Notice tone="error">{profile.fasting.reason}</Notice>
              </div>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Estimates from published formulas, not measurements. You can log your real waist later.
            </p>
          </>
        )}

        {step === 4 && profile?.estimates && (
          <>
            <Eyebrow>Step 4 · Your target</Eyebrow>
            <h1 className="mt-2 font-serif text-[34px] leading-[1.05]">Where would you like to be?</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              You're {profile.user.weightKg} kg now. A healthy range for your height is {profile.estimates.healthyWeightKg.min}–
              {profile.estimates.healthyWeightKg.max} kg.
            </p>
            <Field className="mt-6" label="Target weight" suffix="kg" inputMode="decimal" placeholder={String(profile.estimates.healthyWeightKg.max)} value={target} onChange={(e) => setTarget(e.target.value)} />
            <TargetPreview profile={profile} targetKg={targetKg} />
          </>
        )}

        {error && (
          <div className="mt-4">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
        {step === 1 && (
          <Button block size="lg" disabled={!name.trim()} onClick={() => setStep(2)}>
            Continue
          </Button>
        )}
        {step === 2 && (
          <Button block size="lg" disabled={!bodyValid} loading={busy} onClick={saveBody}>
            See my starting point
          </Button>
        )}
        {step === 3 && (
          <Button block size="lg" onClick={() => setStep(4)}>
            Set my target
          </Button>
        )}
        {step === 4 && (
          <Button block size="lg" loading={busy} disabled={!!target && !(targetKg >= 25 && targetKg <= 300)} onClick={saveTarget}>
            {target ? "Start with ILMU" : "Skip for now"}
          </Button>
        )}
      </div>
    </div>
  );
}

function TargetPreview({ profile, targetKg }: { profile: Profile; targetKg: number }) {
  const current = profile.user.weightKg;
  const heightM = (profile.user.heightCm ?? 0) / 100;
  if (!current || !heightM || !(targetKg >= 25 && targetKg <= 300)) return null;
  // Mirrors the backend's assessTarget so the preview updates while typing; the server's version is saved on finish.
  const change = Math.round((current - targetKg) * 10) / 10;
  const bmi = Math.round((targetKg / (heightM * heightM)) * 10) / 10;
  const weeks = change > 0 ? Math.ceil(change / 0.5) : null;
  return (
    <div className="mt-6 animate-rise">
      <div className="grid grid-cols-3 gap-px border border-border bg-border">
        <div className="bg-card p-3">
          <Stat label={change >= 0 ? "To lose" : "To gain"} value={Math.abs(change)} unit="kg" />
        </div>
        <div className="bg-card p-3">
          <Stat label="Target BMI" value={bmi} />
        </div>
        <div className="bg-card p-3">
          <Stat label="At 0.5kg/wk" value={weeks ?? "–"} unit={weeks ? "wks" : undefined} />
        </div>
      </div>
      {bmi < 18.5 && (
        <div className="mt-3">
          <Notice tone="warn">This target is below the healthy range for your height. Pick a target inside the range, or check with a doctor first.</Notice>
        </div>
      )}
    </div>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto no-scrollbar">
      <div className="relative flex flex-1 flex-col justify-end px-5 pb-6">
        <WindowMark />
        <Eyebrow className="animate-rise">Bila-Bila Makan · ILMU</Eyebrow>
        <h1 className="mt-3 font-serif text-[46px] leading-[0.98] tracking-tight animate-rise [animation-delay:60ms]">
          Keep the food
          <br />
          you love.
          <br />
          <span className="text-muted-foreground">Change when.</span>
        </h1>
        <p className="mt-5 max-w-[34ch] text-[15px] leading-relaxed text-muted-foreground animate-rise [animation-delay:120ms]">
          Tell ILMU which meals matter, from Sunday dim sum to Friday nasi lemak. It builds a fasting routine around them.
        </p>
      </div>
      <div className="shrink-0 px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <Button block size="lg" onClick={onStart}>
          Get started
        </Button>
        <p className="mt-3 text-center text-[11px] leading-snug text-muted-foreground">
          A lifestyle planning tool, not medical advice. Speak to a doctor first if you are pregnant, under 18, diabetic, on regular
          medication or have a history of disordered eating.
        </p>
      </div>
    </div>
  );
}

/** A 24-hour dial with the eating window cut out: the app's idea in one mark. */
function WindowMark() {
  const r = 92;
  const c = 2 * Math.PI * r;
  const eatShare = 10 / 24;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  // Food that orbits the dial: the meals the routine is built around.
  const orbit = ["nasi-lemak", "dim-sum-steamed", "mee-sup", "chicken-rice", "roti-canai", "ikan-bakar"];
  return (
    <div className="relative mb-auto flex justify-center overflow-hidden pt-8">
      <div className="relative size-[240px] max-w-full">
        <div className="absolute inset-0 animate-spin-slow">
          {orbit.map((food, i) => {
            const a = (i / orbit.length) * 2 * Math.PI;
            return (
              <span
                key={food}
                className="absolute animate-pop"
                style={{ left: `calc(50% + ${Math.cos(a) * 120}px - 17px)`, top: `calc(50% + ${Math.sin(a) * 120}px - 17px)`, animationDelay: `${600 + i * 90}ms` }}
              >
                <span className="inline-block animate-[spin_24s_linear_infinite_reverse]">
                  <FoodIcon id={food} size={34} />
                </span>
              </span>
            );
          })}
        </div>
        <svg viewBox="0 0 220 220" aria-hidden="true" className="absolute inset-[10px] -rotate-90">
          <circle cx="110" cy="110" r={r} fill="none" stroke="var(--border)" strokeWidth="18" />
          <circle
            cx="110"
            cy="110"
            r={r}
            fill="none"
            stroke="var(--foreground)"
            strokeWidth="18"
            strokeDasharray={`${drawn ? c * eatShare : 0} ${c}`}
            strokeDashoffset={-c * (10 / 24)}
            style={{ transition: "stroke-dasharray 1.6s cubic-bezier(0.2, 0.9, 0.3, 1) 200ms" }}
          />
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * 2 * Math.PI;
            const inner = i % 6 === 0 ? 66 : 72;
            return (
              <line
                key={i}
                x1={110 + Math.cos(a) * inner}
                y1={110 + Math.sin(a) * inner}
                x2={110 + Math.cos(a) * 76}
                y2={110 + Math.sin(a) * 76}
                stroke="var(--muted-foreground)"
                strokeWidth={i % 6 === 0 ? 1.5 : 1}
              />
            );
          })}
        </svg>
        {/* sweeping clock hand */}
        <div className="absolute inset-[10px] animate-[spin_12s_linear_infinite]">
          <span className="absolute top-[30px] left-1/2 h-[80px] w-0.5 -translate-x-1/2 bg-foreground" />
          <span className="absolute top-1/2 left-1/2 size-3 -translate-1/2 bg-foreground" />
        </div>
      </div>
    </div>
  );
}
