import { useState } from "react";
import { useApp } from "../app-context.tsx";
import { ZONES, loadPuasa, prayerMinutes, savePuasa, toTime, zoneOf } from "../lib/puasa.ts";
import { clock, isoDate } from "../time.ts";
import { FoodIcon } from "./FoodIcon.tsx";
import { Switch } from "./ReminderSettings.tsx";
import { Eyebrow, cx } from "./ui.tsx";

/** Puasa mode switch, zone picker and today's imsak / subuh / maghrib. */
export function PuasaSettings({ compact = false }: { compact?: boolean }) {
  const { notify, profile } = useApp();
  const [settings, setSettings] = useState(loadPuasa);
  const zone = zoneOf(settings.zone);
  const times = prayerMinutes(isoDate(), zone);

  const update = (next: typeof settings) => {
    setSettings(next);
    savePuasa(next);
  };

  return (
    <div className={cx("overflow-hidden border transition-colors", settings.enabled ? "border-chart-5 bg-chart-5/8" : "border-border")}>
      <div className="flex items-center gap-3 p-4">
        <span className={cx("flex size-11 shrink-0 items-center justify-center transition-colors", settings.enabled ? "bg-chart-5/20" : "bg-foreground/5")}>
          <FoodIcon id="kurma" size={34} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Puasa mode</p>
          <p className="text-xs text-muted-foreground">Ramadan: no food or drink from imsak until maghrib.</p>
        </div>
        <Switch
          checked={settings.enabled}
          label="Puasa mode"
          onChange={(enabled) => {
            update({ ...settings, enabled });
            notify(
              enabled
                ? { title: "Puasa mode is on", body: `Selamat berpuasa, ${profile.user.name}. Your day now follows imsak and maghrib in ${zone.name}.`, tag: "Puasa" }
                : { title: "Puasa mode is off", body: "Back to your usual fasting routine.", tag: "Puasa" },
            );
          }}
        />
      </div>

      {settings.enabled && (
        <div className="border-t border-chart-5/30 px-4 pt-3 pb-4 animate-rise">
          <label className="block">
            <Eyebrow>Your area</Eyebrow>
            <select
              value={settings.zone}
              onChange={(e) => update({ ...settings, zone: e.target.value })}
              className="mt-1.5 h-10 w-full border border-foreground bg-background px-2 text-sm"
            >
              {ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} · {z.state}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-3 grid grid-cols-3 gap-px border border-border bg-border">
            {[
              { label: "Imsak", value: times.imsak, hint: "stop eating" },
              { label: "Subuh", value: times.subuh, hint: "dawn" },
              { label: "Maghrib", value: times.maghrib, hint: "berbuka" },
            ].map((t, i) => (
              <div key={t.label} className="bg-card p-2.5 animate-rise" style={{ animationDelay: `${i * 70}ms` }}>
                <Eyebrow>{t.label}</Eyebrow>
                <p className="mt-1 font-mono text-lg leading-none tabular">{clock(toTime(t.value))}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{t.hint}</p>
              </div>
            ))}
          </div>
          {!compact && (
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              Calculated for {zone.name} using JAKIM's method, so it can differ by a few minutes. Follow your local masjid or JAKIM e-Solat for exact times.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
