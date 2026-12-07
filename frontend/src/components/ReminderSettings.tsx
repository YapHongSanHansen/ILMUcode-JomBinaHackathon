import { useState } from "react";
import { useApp } from "../app-context.tsx";
import { REMINDER_LABELS, type ReminderKind, type ReminderPrefs, loadPrefs, notificationsSupported, savePrefs, showSystemNotification } from "../lib/reminders.ts";
import { BellIcon } from "./icons.tsx";
import { Button, Notice, Section, cx } from "./ui.tsx";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("relative h-6 w-11 shrink-0 border transition-colors duration-300", checked ? "border-primary bg-primary" : "border-foreground bg-transparent")}
    >
      <span
        className={cx(
          "absolute top-0.5 left-0.5 size-[18px] transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.3)]",
          checked ? "translate-x-5 bg-primary-foreground" : "bg-foreground",
        )}
      />
    </button>
  );
}

export function ReminderSettings() {
  const { notify, profile, navigate } = useApp();
  const [prefs, setPrefs] = useState<ReminderPrefs>(loadPrefs);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() =>
    notificationsSupported() ? Notification.permission : "unsupported",
  );

  const update = (next: ReminderPrefs) => {
    setPrefs(next);
    savePrefs(next);
  };

  const enable = async (on: boolean) => {
    if (on && notificationsSupported() && Notification.permission === "default") {
      setPermission(await Notification.requestPermission());
    }
    update({ ...prefs, enabled: on });
    if (on) notify({ title: "Reminders are on", body: `ILMU will nudge you through your routine, ${profile.user.name}.`, tag: "Reminders" });
  };

  const test = () => {
    const sample = {
      id: `test-${Date.now()}`,
      title: "Snap your first meal",
      body: "Your window is open. Take a photo of your first plate and ILMU will check it has enough protein.",
      action: "snap-first" as const,
    };
    notify({ title: sample.title, body: sample.body, tag: "ILMU reminder", onTap: () => navigate({ screen: "snap", firstMeal: true }) });
    void showSystemNotification(sample);
  };

  return (
    <Section className="mt-8" title="Reminders">
      <div className={cx("flex items-center gap-3 border p-4 transition-colors", prefs.enabled ? "border-foreground bg-card" : "border-border")}>
        <span className={cx("flex size-10 shrink-0 items-center justify-center", prefs.enabled ? "bg-primary text-primary-foreground" : "border border-border")}>
          <BellIcon size={20} className={prefs.enabled ? "origin-top animate-[bell_2.4s_ease-in-out_1]" : ""} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">ILMU reminders</p>
          <p className="text-xs text-muted-foreground">Window opening and closing, first-meal checks, meal check-ins.</p>
        </div>
        <Switch checked={prefs.enabled} onChange={(v) => void enable(v)} label="ILMU reminders" />
      </div>

      {prefs.enabled && (
        <div className="animate-rise">
          <ul className="mt-2 divide-y divide-border border border-border">
            {(Object.keys(REMINDER_LABELS) as ReminderKind[]).map((kind) => (
              <li key={kind} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{REMINDER_LABELS[kind].title}</p>
                  <p className="text-xs text-muted-foreground">{REMINDER_LABELS[kind].description}</p>
                </div>
                <Switch checked={prefs[kind]} onChange={(v) => update({ ...prefs, [kind]: v })} label={REMINDER_LABELS[kind].title} />
              </li>
            ))}
          </ul>
          {permission === "denied" && (
            <div className="mt-2">
              <Notice tone="warn">Notifications are blocked in your browser settings, so reminders only show inside the app.</Notice>
            </div>
          )}
          {permission === "unsupported" && (
            <div className="mt-2">
              <Notice>This browser can't show notifications. On iPhone, add Bila-Bila to your Home Screen first (iOS 16.4 or later).</Notice>
            </div>
          )}
          <Button variant="outline" block className="mt-2" onClick={test}>
            Send a test reminder
          </Button>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            Reminders arrive while Bila-Bila is open or running in the background.
          </p>
        </div>
      )}
    </Section>
  );
}
