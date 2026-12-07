import { useState } from "react";
import { api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { type MenuItem, SLOT_LABEL } from "../lib/meals.ts";
import { hhmm, isoDate } from "../time.ts";
import { FoodIcon } from "./FoodIcon.tsx";
import { ChatIcon, CheckIcon } from "./icons.tsx";
import { Badge, Button, Eyebrow, Notice, Sheet, cx } from "./ui.tsx";

const BALANCE_LABEL = { 1: "Treat", 2: "In balance", 3: "Everyday pick" } as const;

export function BalanceDots({ value, className }: { value: 1 | 2 | 3; className?: string }) {
  return (
    <span className={cx("inline-flex gap-0.5", className)} aria-label={BALANCE_LABEL[value]} title={BALANCE_LABEL[value]}>
      {[1, 2, 3].map((n) => (
        <span key={n} className={cx("h-1.5 w-3", n <= value ? "bg-chart-1" : "bg-border")} />
      ))}
    </span>
  );
}

/** A horizontally scrolling rail of suggestions, with a detail sheet on tap. */
export function MealRail({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState<MenuItem | null>(null);
  return (
    <>
      <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2.5 overflow-x-auto overscroll-x-contain no-scrollbar px-5 pb-1">
        {items.map((item, i) => (
          <button
            key={item.id}
            onClick={() => setOpen(item)}
            className="pressable group relative flex w-[148px] shrink-0 snap-start flex-col border border-border bg-card p-3 text-left hover:border-foreground animate-rise"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <span className="flex h-20 items-center justify-center bg-foreground/[0.04] transition-colors group-hover:bg-foreground/[0.07]">
              <span className="animate-float transition-transform duration-500 group-hover:scale-110" style={{ animationDelay: `${i * 0.4}s` }}>
                <FoodIcon id={item.id} size={58} />
              </span>
            </span>
            <span className="mt-2.5 line-clamp-2 min-h-[2.5em] text-sm leading-tight font-medium">{item.name}</span>
            <span className="mt-1.5 flex items-center justify-between">
              <span className="font-mono text-[11px] text-muted-foreground tabular">
                {item.kcal[0]}–{item.kcal[1]}
              </span>
              <BalanceDots value={item.balance} />
            </span>
          </button>
        ))}
      </div>
      <MealDetail item={open} onClose={() => setOpen(null)} />
    </>
  );
}

export function MealGrid({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState<MenuItem | null>(null);
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((item, i) => (
          <button
            key={item.id}
            onClick={() => setOpen(item)}
            className="pressable group flex flex-col border border-border bg-card p-3 text-left hover:border-foreground animate-rise"
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <span className="flex items-start justify-between">
              <span className="-m-1 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110">
                <FoodIcon id={item.id} size={52} />
              </span>
              {item.balance === 1 && <Badge tone="fast">Treat</Badge>}
            </span>
            <span className="mt-3 text-[15px] leading-tight font-medium">{item.name}</span>
            {item.alt && <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.alt}</span>}
            <span className="mt-auto flex items-center justify-between pt-3">
              <span className="font-mono text-[11px] text-muted-foreground tabular">{item.kcal[0]}–{item.kcal[1]} kcal</span>
              <BalanceDots value={item.balance} />
            </span>
          </button>
        ))}
      </div>
      <MealDetail item={open} onClose={() => setOpen(null)} />
    </>
  );
}

function MealDetail({ item, onClose }: { item: MenuItem | null; onClose: () => void }) {
  const { userId, askIlmu, notify } = useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const log = async () => {
    if (!item) return;
    setSaving(true);
    setError(null);
    try {
      await api.addMeal(userId, {
        eatenAt: `${isoDate()}T${hhmm()}`,
        name: item.name,
        note: item.tip,
        kcalMin: item.kcal[0],
        kcalMax: item.kcal[1],
        source: "manual",
      });
      notify({ title: `${item.name} logged`, body: "Saved to today in your meal calendar.", tag: "Logged" });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not log it.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={item !== null} onClose={onClose} title={item?.name ?? ""}>
      {item && (
        <div className="pb-2">
          <div className="relative flex h-36 items-center justify-center overflow-hidden border border-border bg-foreground/[0.04]">
            <span className="absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(45deg,currentColor_0_1px,transparent_1px_10px)]" />
            <span className="relative animate-pop">
              <FoodIcon id={item.id} size={112} strokeWidth={1.25} />
            </span>
          </div>
          {item.alt && <Eyebrow className="mt-3">{item.alt}</Eyebrow>}
          <div className="mt-3 flex items-end justify-between border-b border-foreground pb-3">
            <p className="font-mono text-3xl tracking-tight tabular">
              {item.kcal[0]}–{item.kcal[1]}
              <span className="ml-1.5 text-sm text-muted-foreground">kcal</span>
            </p>
            <span className="flex flex-col items-end gap-1">
              <BalanceDots value={item.balance} />
              <span className="text-xs font-medium text-muted-foreground">{BALANCE_LABEL[item.balance]}</span>
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.slots.map((s) => (
              <Badge key={s}>{SLOT_LABEL[s]}</Badge>
            ))}
            {item.gentle && <Badge tone="eat">Breaks a fast well</Badge>}
            {item.filling && <Badge tone="info">Keeps you full</Badge>}
          </div>
          <p className="mt-4 font-serif text-xl leading-snug">{item.why}</p>
          <div className="mt-4 border-l-2 border-chart-1 bg-chart-1/8 px-3 py-2.5">
            <Eyebrow className="text-chart-1">How to order it</Eyebrow>
            <p className="mt-1 text-[15px] leading-snug">{item.tip}</p>
          </div>
          {error && (
            <div className="mt-3">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button size="lg" loading={saving} onClick={log}>
              <CheckIcon size={18} /> I'm having this
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                onClose();
                askIlmu(`I'm thinking of having ${item.name}. Does it fit my routine today, and how should I order it?`);
              }}
            >
              <ChatIcon size={18} /> Ask ILMU
            </Button>
          </div>
          <p className="mt-3 text-center text-[11px] text-muted-foreground">Calorie ranges are rough guides for a typical portion.</p>
        </div>
      )}
    </Sheet>
  );
}
