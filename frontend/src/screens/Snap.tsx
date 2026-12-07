import { useCallback, useEffect, useRef, useState } from "react";
import { type EstimateResult, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { useCountUp } from "../components/motion.ts";
import { ChatIcon, CheckIcon, CloseIcon, ImageIcon, LeafIcon } from "../components/icons.tsx";
import { type PlateCheck, askAboutPlate, checkPlate, saveFirstMeal } from "../lib/plate.ts";
import { Badge, Button, Eyebrow, Field, IconButton, Notice, Spinner, cx } from "../components/ui.tsx";
import { hhmm, isoDate } from "../time.ts";

type Stage =
  | { kind: "camera" }
  | { kind: "plate"; photo: Blob; url: string; tilt: number | null }
  | { kind: "working"; url: string }
  | { kind: "result"; url: string; result: EstimateResult };

const MAX_TILT = 15;
const PLATE_PRESETS = [
  { cm: 20, label: "Side plate" },
  { cm: 23, label: "Mamak plate" },
  { cm: 26, label: "Dinner plate" },
];

/** Tilt from flat in degrees, from DeviceOrientation beta/gamma. Null until the sensor reports. */
function useTilt() {
  const [tilt, setTilt] = useState<number | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);

  const listen = useCallback(() => {
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      const rad = Math.PI / 180;
      // Angle between the phone's back and straight down: 0 when lying flat, face up.
      const cos = Math.cos(e.beta * rad) * Math.cos(e.gamma * rad);
      setTilt(Math.acos(Math.max(-1, Math.min(1, cos))) / rad);
    };
    window.addEventListener("deviceorientation", onOrientation);
    return () => window.removeEventListener("deviceorientation", onOrientation);
  }, []);

  useEffect(() => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (DOE && typeof DOE.requestPermission === "function") {
      setNeedsPermission(true);
      return;
    }
    return listen();
  }, [listen]);

  const requestPermission = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> };
    try {
      if ((await DOE.requestPermission()) === "granted") {
        setNeedsPermission(false);
        listen();
      }
    } catch {
      setNeedsPermission(false);
    }
  };

  return { tilt, needsPermission, requestPermission };
}

export function Snap() {
  const { back, route } = useApp();
  const firstMeal = !!route.firstMeal;
  const [stage, setStage] = useState<Stage>({ kind: "camera" });
  // One object URL per captured photo, shared by every stage that shows it.
  const photoUrl = useRef<string | null>(null);
  const keepPhoto = (photo: Blob) => {
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    photoUrl.current = URL.createObjectURL(photo);
    return photoUrl.current;
  };
  useEffect(() => () => {
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
  }, []);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-black text-white animate-fade-in">
      {stage.kind === "camera" && (
        <Camera
          firstMeal={firstMeal}
          onClose={back}
          onCapture={(photo, tilt) => setStage({ kind: "plate", photo, url: keepPhoto(photo), tilt })}
        />
      )}
      {stage.kind !== "camera" && (
        <Review firstMeal={firstMeal} stage={stage} setStage={setStage} onRetake={() => setStage({ kind: "camera" })} onClose={back} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ camera

function Camera({ onCapture, onClose, firstMeal }: { onCapture: (photo: Blob, tilt: number | null) => void; onClose: () => void; firstMeal: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "unavailable">("starting");
  const { tilt, needsPermission, requestPermission } = useTilt();

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setStatus("unavailable");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus("live");
      } catch {
        setStatus("unavailable");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const shoot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    canvas.toBlob((blob) => blob && onCapture(blob, tilt), "image/jpeg", 0.92);
  };

  const level = tilt === null ? null : tilt <= MAX_TILT;

  return (
    <>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted className="absolute inset-0 size-full object-cover" />

        {/* framing guide: dim everything outside the circle */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={cx(
              "aspect-square w-[78%] rounded-full border-2 border-dashed transition-colors shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]",
              level === false ? "border-[var(--chart-3)]" : "border-white",
            )}
          />
          {/* bubble level */}
          {tilt !== null && (
            <div className="absolute flex size-14 items-center justify-center rounded-full border border-white/60">
              <span
                className={cx("size-4 rounded-full transition-transform", level ? "bg-[var(--chart-1)]" : "bg-[var(--chart-3)]")}
                style={{ transform: `translate(${Math.min(tilt, 30) * 0.7}px, 0)` }}
              />
            </div>
          )}
        </div>

        <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between p-3">
          <IconButton label="Close camera" onClick={onClose} className="text-white hover:bg-white/10">
            <CloseIcon />
          </IconButton>
          {firstMeal && (
            <span className="mt-2 flex items-center gap-1.5 bg-white px-2 py-1 text-xs font-medium text-black animate-pop">
              <LeafIcon size={12} /> First meal check
            </span>
          )}
          {needsPermission && (
            <button onClick={requestPermission} className="mt-2 border border-white/60 px-2 py-1 text-xs font-medium">
              Enable level
            </button>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-6 pt-10 pb-4 text-center">
          <p className="font-serif text-xl leading-snug">Take the photo from directly above and keep the entire plate inside the circle.</p>
          {level === false && <p className="mt-1 text-[13px] font-medium text-[var(--chart-3)]">Hold the phone flatter · {Math.round(tilt!)}°</p>}
          {level === true && <p className="mt-1 text-[13px] font-medium text-[var(--chart-1)]">Level. Good to go</p>}
        </div>

        {status === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Spinner />
          </div>
        )}
        {status === "unavailable" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-10 text-center">
            <p className="font-serif text-2xl">Camera not available</p>
            <p className="text-sm text-white/70">Allow camera access in your browser, or choose a photo you've already taken from above.</p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between px-8 pt-5 pb-[max(env(safe-area-inset-bottom),28px)]">
        <IconButton label="Choose a photo" onClick={() => fileRef.current?.click()} className="text-white hover:bg-white/10">
          <ImageIcon />
        </IconButton>
        <button
          onClick={status === "live" ? shoot : () => fileRef.current?.click()}
          aria-label="Take photo"
          className="flex size-[76px] items-center justify-center rounded-full border-4 border-white transition-transform active:scale-95"
        >
          <span className="size-[60px] rounded-full bg-white" />
        </button>
        <span className="size-11" />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onCapture(file, null);
            e.target.value = "";
          }}
        />
      </div>
    </>
  );
}

// ------------------------------------------------------------------ review and result

const WORKING_LINES = ["Checking the photo…", "Finding the plate…", "Naming the food…", "Sizing each portion…", "Working out a range…"];

function Review({
  firstMeal,
  stage,
  setStage,
  onRetake,
  onClose,
}: {
  firstMeal: boolean;
  stage: Exclude<Stage, { kind: "camera" }>;
  setStage: (s: Stage) => void;
  onRetake: () => void;
  onClose: () => void;
}) {
  const { userId, navigate, askIlmu, notify } = useApp();
  const [diameter, setDiameter] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [logged, setLogged] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (stage.kind !== "working") return;
    setLine(0);
    const timer = setInterval(() => setLine((l) => Math.min(l + 1, WORKING_LINES.length - 1)), 2200);
    return () => clearInterval(timer);
  }, [stage.kind]);

  const estimated = stage.kind === "result" && stage.result.status === "estimated" ? stage.result : null;
  const plate = estimated ? checkPlate(estimated.items) : null;
  useEffect(() => {
    if (!firstMeal || !estimated || !plate) return;
    saveFirstMeal({
      date: isoDate(),
      dishName: estimated.dishName || "First meal",
      kcalMin: estimated.totalKcal.min,
      kcalMax: estimated.totalKcal.max,
      score: plate.score,
      headline: plate.headline,
    });
    // Saving once per estimate is enough; plate is derived from estimated.
  }, [firstMeal, estimated]);

  const estimate = async (plateCm: number | null) => {
    if (stage.kind !== "plate") return;
    setError(null);
    const { photo, url, tilt } = stage;
    setStage({ kind: "working", url });
    try {
      setStage({ kind: "result", url, result: await api.estimateCalories(userId, photo, plateCm, tilt) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not estimate.");
      setStage({ kind: "plate", photo, url, tilt });
    }
  };

  const sendPortion = async (estimateId: string) => {
    if (stage.kind !== "result") return;
    setError(null);
    const { url, result } = stage;
    setStage({ kind: "working", url });
    try {
      setStage({ kind: "result", url, result: await api.answerPortion(userId, estimateId, answer.trim()) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not estimate.");
      setStage({ kind: "result", url, result });
    }
  };

  const logMeal = async () => {
    if (stage.kind !== "result" || stage.result.status !== "estimated") return;
    setBusy(true);
    setError(null);
    const r = stage.result;
    try {
      await api.addMeal(userId, {
        eatenAt: `${isoDate()}T${hhmm()}`,
        name: (r.dishName || "Meal").slice(0, 80),
        note: r.items.map((i) => i.name).join(", ").slice(0, 300) || null,
        kcalMin: Math.min(r.totalKcal.min, 5000),
        kcalMax: Math.min(r.totalKcal.max, 5000),
        source: "photo",
      });
      setLogged(true);
      notify({ title: "Meal logged", body: `${r.dishName || "Your plate"} · ${r.totalKcal.min}–${r.totalKcal.max} kcal`, tag: "Logged" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not log the meal.");
    } finally {
      setBusy(false);
    }
  };

  const diameterNum = Number(diameter);
  const diameterValid = diameterNum >= 10 && diameterNum <= 50;
  const retake = stage.kind === "result" && stage.result.status === "retake";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background text-foreground">
      <div className="relative h-[38%] shrink-0 overflow-hidden bg-black">
        <img src={stage.url} alt="Your plate" className={cx("size-full object-cover", retake && "opacity-60 grayscale")} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={cx(
              "aspect-square h-[88%] rounded-full border-2 border-dashed transition-colors duration-500",
              retake ? "border-destructive" : estimated ? "border-[var(--chart-1)]" : "border-white/80",
              stage.kind === "working" && "animate-spin-slow",
            )}
          />
        </div>
        {stage.kind === "working" && (
          <>
            <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-white shadow-[0_0_18px_4px_rgba(255,255,255,0.7)] animate-scan" />
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_30%,rgba(255,255,255,0.12)_50%,transparent_70%)] bg-[length:200%_100%] animate-shimmer" />
          </>
        )}
        {estimated && (
          <span className="absolute right-3 bottom-3 flex size-10 items-center justify-center bg-[var(--chart-1)] text-white animate-pop">
            <CheckIcon size={22} strokeWidth={2.5} />
          </span>
        )}
        <IconButton label="Close" onClick={onClose} className="absolute top-3 left-3 bg-black/40 text-white hover:bg-black/60">
          <CloseIcon />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar px-5 pt-5 pb-8">
        {stage.kind === "plate" && (
          <div className="animate-rise">
            <Eyebrow>Plate size</Eyebrow>
            <h2 className="mt-1 font-serif text-[28px] leading-tight">How wide is the plate?</h2>
            <p className="mt-1 text-sm text-muted-foreground">ILMU uses it as a ruler for portion size.</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {PLATE_PRESETS.map((p) => (
                <button
                  key={p.cm}
                  onClick={() => setDiameter(String(p.cm))}
                  aria-pressed={diameter === String(p.cm)}
                  className={cx("border px-2 py-2.5 text-left transition-colors", diameter === String(p.cm) ? "border-foreground bg-primary text-primary-foreground" : "border-border hover:border-foreground")}
                >
                  <span className="block font-mono text-lg leading-none tabular">{p.cm}<span className="text-xs opacity-70"> cm</span></span>
                  <span className="mt-1 block text-[11px] opacity-70">{p.label}</span>
                </button>
              ))}
            </div>
            <Field className="mt-5" label="Or enter it" type="number" inputMode="decimal" suffix="cm" placeholder="26" value={diameter} onChange={(e) => setDiameter(e.target.value)} error={diameter && !diameterValid ? "Between 10 and 50 cm" : null} />
            {error && (
              <div className="mt-4">
                <Notice tone="error">{error}</Notice>
              </div>
            )}
            <div className="mt-6 flex flex-col gap-2">
              <Button size="lg" disabled={!diameterValid} onClick={() => estimate(diameterNum)}>
                Estimate calories
              </Button>
              <Button size="lg" variant="outline" onClick={() => estimate(null)}>
                I don't know
              </Button>
              <Button variant="ghost" onClick={onRetake}>
                Retake photo
              </Button>
            </div>
          </div>
        )}

        {stage.kind === "working" && (
          <div className="flex flex-col items-center pt-10 text-center" aria-live="polite">
            <Spinner />
            <p key={line} className="mt-4 font-serif text-2xl animate-rise">
              {WORKING_LINES[line]}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">This usually takes about ten seconds.</p>
          </div>
        )}

        {stage.kind === "result" && stage.result.status === "retake" && (
          <div className="animate-rise">
            <Eyebrow className="text-destructive">Retake needed</Eyebrow>
            <h2 className="mt-1 font-serif text-[28px] leading-tight">Let's try that again</h2>
            <ul className="mt-4 space-y-2">
              {stage.result.issues.map((issue) => (
                <li key={issue.code} className="border-l-2 border-destructive bg-destructive/8 px-3 py-2.5 text-[15px]">
                  {issue.message}
                </li>
              ))}
            </ul>
            <Button block size="lg" className="mt-6" onClick={onRetake}>
              Retake photo
            </Button>
          </div>
        )}

        {stage.kind === "result" && stage.result.status === "need_portion" && (
          <div className="animate-rise">
            <Eyebrow>{stage.result.dishName || "One quick question"}</Eyebrow>
            <h2 className="mt-1 font-serif text-[28px] leading-tight">{stage.result.question}</h2>
            {stage.result.items.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {stage.result.items.map((item) => (
                  <Badge key={item}>{item}</Badge>
                ))}
              </div>
            )}
            <Field className="mt-5" label="Your answer" placeholder="e.g. 1.5 scoops" value={answer} maxLength={60} onChange={(e) => setAnswer(e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["Small", "Medium", "Large", "1", "2", "3"].map((q) => (
                <button key={q} onClick={() => setAnswer(q)} className="border border-border px-2.5 py-1 text-sm hover:border-foreground">
                  {q}
                </button>
              ))}
            </div>
            {stage.result.warnings.map((w) => (
              <div key={w} className="mt-4">
                <Notice tone="warn">{w}</Notice>
              </div>
            ))}
            {error && (
              <div className="mt-4">
                <Notice tone="error">{error}</Notice>
              </div>
            )}
            <Button block size="lg" className="mt-6" disabled={!answer.trim()} onClick={() => sendPortion((stage.result as { estimateId: string }).estimateId)}>
              Get my estimate
            </Button>
          </div>
        )}

        {stage.kind === "result" && stage.result.status === "estimated" && (
          <EstimatedView
            firstMeal={firstMeal}
            plate={plate!}
            onAsk={() => askIlmu(askAboutPlate(estimated!.dishName, estimated!.items, firstMeal))}
            result={stage.result}
            logged={logged}
            busy={busy}
            error={error}
            onLog={logMeal}
            onDone={() => navigate({ tab: "log" })}
            onAgain={onRetake}
          />
        )}
      </div>
    </div>
  );
}

function EstimatedView({
  firstMeal,
  plate,
  onAsk,
  result,
  logged,
  busy,
  error,
  onLog,
  onDone,
  onAgain,
}: {
  firstMeal: boolean;
  plate: PlateCheck;
  onAsk: () => void;
  result: Extract<EstimateResult, { status: "estimated" }>;
  logged: boolean;
  busy: boolean;
  error: string | null;
  onLog: () => void;
  onDone: () => void;
  onAgain: () => void;
}) {
  // Range bars share one scale so items can be compared at a glance.
  const scaleMax = Math.max(...result.items.map((i) => i.kcalMax), 1);
  const min = useCountUp(result.totalKcal.min);
  const max = useCountUp(result.totalKcal.max);
  return (
    <div className="animate-rise">
      <Eyebrow>{firstMeal ? "First meal check" : "Estimated range"}</Eyebrow>
      <h2 className="mt-1 font-serif text-[28px] leading-tight">{result.dishName || "Your plate"}</h2>
      <p className="mt-3 font-mono text-[44px] leading-none tracking-tight tabular">
        {min}–{max}
        <span className="ml-2 text-base text-muted-foreground">kcal</span>
      </p>

      <PlatePanel plate={plate} firstMeal={firstMeal} onAsk={onAsk} />

      <Eyebrow className="mt-6">On the plate</Eyebrow>
      <ul className="mt-2 divide-y divide-border border-t border-foreground">
        {result.items.map((item) => (
          <li key={item.name} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="font-medium">{item.name}</span>
                <span className="ml-2 text-xs text-muted-foreground">{item.portion}</span>
              </span>
              <span className="shrink-0 font-mono text-sm tabular">
                {item.kcalMin}–{item.kcalMax}
              </span>
            </div>
            <div className="relative mt-2 h-1.5 bg-border">
              <span
                className="absolute inset-y-0 origin-left bg-foreground animate-fill-bar"
                style={{ left: `${(item.kcalMin / scaleMax) * 100}%`, width: `${Math.max(((item.kcalMax - item.kcalMin) / scaleMax) * 100, 1.5)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      {result.assumptions && <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{result.assumptions}</p>}
      {result.warnings.map((w) => (
        <div key={w} className="mt-3">
          <Notice tone="warn">{w}</Notice>
        </div>
      ))}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2">
        {logged ? (
          <Button size="lg" onClick={onDone}>
            Logged ✓ · View my calendar
          </Button>
        ) : (
          <Button size="lg" loading={busy} onClick={onLog}>
            Log this meal
          </Button>
        )}
        <Button variant="outline" onClick={onAgain}>
          Snap another plate
        </Button>
      </div>
      <p className="mt-4 text-center text-[11px] text-muted-foreground">An estimate from a photo, not a nutritional analysis.</p>
    </div>
  );
}

/** Protein, vegetables and carb share at a glance, with ILMU's suggestions. */
function PlatePanel({ plate, firstMeal, onAsk }: { plate: PlateCheck; firstMeal: boolean; onAsk: () => void }) {
  const checks = [
    { ok: plate.hasProtein, label: "Protein", value: plate.share.protein },
    { ok: plate.hasVeg, label: "Vegetables", value: plate.share.veg },
    { ok: !plate.carbHeavy, label: "Rice & noodles", value: plate.share.carb },
  ];
  return (
    <div className={cx("mt-5 border p-4", plate.score === 3 ? "border-chart-1 bg-chart-1/8" : "border-chart-3 bg-chart-3/8")}>
      <div className="flex items-center justify-between">
        <p className="font-serif text-xl">{plate.headline}</p>
        <span className="flex gap-1" aria-label={`${plate.score} of 3`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={cx("size-2.5 animate-pop", i < plate.score ? (plate.score === 3 ? "bg-chart-1" : "bg-chart-3") : "bg-border")}
              style={{ animationDelay: `${300 + i * 120}ms` }}
            />
          ))}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {checks.map((c, i) => (
          <div key={c.label} className="animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
            <div className="flex items-center gap-1">
              <span className={cx("flex size-4 items-center justify-center text-white", c.ok ? "bg-chart-1" : "bg-chart-3")}>
                {c.ok ? <CheckIcon size={11} strokeWidth={3} /> : <span className="text-[11px] font-bold leading-none">!</span>}
              </span>
              <span className="text-xs font-medium">{c.label}</span>
            </div>
            <div className="mt-1.5 h-1 bg-border">
              <div className={cx("h-full origin-left animate-fill-bar", c.ok ? "bg-chart-1" : "bg-chart-3")} style={{ width: `${Math.max(4, Math.round(c.value * 100))}%`, animationDelay: `${200 + i * 120}ms` }} />
            </div>
          </div>
        ))}
      </div>
      <Eyebrow className="mt-4">ILMU suggests</Eyebrow>
      <ul className="mt-1.5 space-y-1.5 stagger">
        {plate.tips.map((tip, i) => (
          <li key={tip} className="flex gap-2 text-sm leading-snug" style={{ "--i": i } as React.CSSProperties}>
            <span className="mt-1.5 size-1.5 shrink-0 bg-foreground" />
            {tip}
          </li>
        ))}
      </ul>
      <button onClick={onAsk} className="pressable mt-4 flex w-full items-center justify-center gap-2 border border-foreground bg-background py-2.5 text-sm font-medium hover:bg-foreground/8">
        <ChatIcon size={16} /> {firstMeal ? "Ask ILMU about my first meal" : "Ask ILMU about this plate"}
      </button>
      <p className="mt-2 text-[11px] text-muted-foreground">A quick check from the food names, not a nutrition analysis.</p>
    </div>
  );
}
