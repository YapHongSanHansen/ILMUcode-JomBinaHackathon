import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ApiError, type Profile, api } from "./api.ts";
import { AppContext, type AppState, type Banner, type Route, type Tab, useApp } from "./app-context.tsx";
import { PhoneFrame } from "./components/PhoneFrame.tsx";
import { CalendarIcon, CameraIcon, ChatIcon, SparkIcon, TodayIcon, UserIcon } from "./components/icons.tsx";
import { Button, Spinner, cx } from "./components/ui.tsx";
import { getFirstMeal } from "./lib/plate.ts";
import { loadSchedule } from "./lib/schedule.ts";
import { type Reminder, loadPrefs, markFired, remindersFor, showSystemNotification, wasFired } from "./lib/reminders.ts";
import { Chat } from "./screens/Chat.tsx";
import { Eat } from "./screens/Eat.tsx";
import { KeptMeals } from "./screens/KeptMeals.tsx";
import { Log } from "./screens/Log.tsx";
import { Me } from "./screens/Me.tsx";
import { Onboarding } from "./screens/Onboarding.tsx";
import { Routine } from "./screens/Routine.tsx";
import { Snap } from "./screens/Snap.tsx";
import { Today } from "./screens/Today.tsx";

const USER_KEY = "bbm.userId";
const THEME_KEY = "bbm.theme";

function initialTheme(): "light" | "dark" {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function App() {
  const [userId, setUserId] = useState(() => localStorage.getItem(USER_KEY));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>({ tab: "today", screen: null });
  const [theme, setTheme] = useState(initialTheme);
  const [banners, setBanners] = useState<(Banner & { id: number })[]>([]);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const bannerId = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#141412" : "#f4f4f4");
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const load = useCallback(async (id: string) => {
    setLoadError(null);
    try {
      setProfile(await api.getProfile(id));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        // The server no longer knows this user (for example a fresh database): start again.
        localStorage.removeItem(USER_KEY);
        setUserId(null);
      } else {
        setLoadError(error instanceof Error ? error.message : "Could not load your profile.");
      }
    }
  }, []);

  useEffect(() => {
    if (userId && !profile) void load(userId);
  }, [userId, profile, load]);

  const navigate = useCallback(
    (to: Partial<Route>) =>
      setRoute((current) => ({ tab: to.tab ?? current.tab, screen: to.screen === undefined ? null : to.screen, firstMeal: to.firstMeal })),
    [],
  );

  const notify = useCallback((banner: Banner) => {
    const id = ++bannerId.current;
    setBanners((list) => [...list.slice(-2), { ...banner, id }]);
  }, []);

  const state = useMemo<AppState | null>(() => {
    if (!userId || !profile) return null;
    return {
      userId,
      profile,
      setProfile,
      navigate,
      back: () => setRoute((current) => ({ ...current, screen: null, firstMeal: false })),
      route,
      theme,
      toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
      signOut: () => {
        localStorage.removeItem(USER_KEY);
        setProfile(null);
        setUserId(null);
        setRoute({ tab: "today", screen: null });
      },
      notify,
      askIlmu: (message) => {
        setPendingAsk(message);
        setRoute({ tab: "chat", screen: null });
      },
      pendingAsk,
      clearPendingAsk: () => setPendingAsk(null),
    };
  }, [userId, profile, theme, route, navigate, notify, pendingAsk]);

  let content: React.ReactNode;
  if (!userId) {
    content = (
      <Onboarding
        onDone={(created) => {
          localStorage.setItem(USER_KEY, created.user.id);
          setProfile(created);
          setUserId(created.user.id);
          setRoute({ tab: "today", screen: null });
        }}
      />
    );
  } else if (!state) {
    content = (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        {loadError ? (
          <>
            <p className="font-serif text-2xl">Can't load your profile</p>
            <p className="text-sm text-muted-foreground">{loadError}</p>
            <Button variant="outline" onClick={() => void load(userId)}>
              Try again
            </Button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    );
  } else {
    content = (
      <AppContext.Provider value={state}>
        <Shell route={route} />
        <ReminderScheduler />
      </AppContext.Provider>
    );
  }

  return (
    <PhoneFrame>
      {content}
      <div id="overlay-root" className="pointer-events-none absolute inset-0 z-50" />
      <BannerStack banners={banners} onDismiss={(id) => setBanners((list) => list.filter((b) => b.id !== id))} />
    </PhoneFrame>
  );
}

function Shell({ route }: { route: Route }) {
  if (route.screen) {
    const Screen = { snap: Snap, kept: KeptMeals, routine: Routine, eat: Eat }[route.screen];
    return (
      <div key={route.screen} className={cx("flex min-h-0 flex-1 flex-col", route.screen === "snap" ? "animate-sheet-up" : "animate-push-in")}>
        <Screen />
      </div>
    );
  }

  return (
    <>
      <main key={route.tab} className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar animate-fade-in">
        {route.tab === "today" && <Today />}
        {route.tab === "log" && <Log />}
        {route.tab === "chat" && <Chat />}
        {route.tab === "me" && <Me />}
      </main>
      <TabBar tab={route.tab} />
    </>
  );
}

// ------------------------------------------------------------------ reminders

/** Watches the routine and fires ILMU's reminders as their time comes. Renders nothing. */
function ReminderScheduler() {
  const { userId, profile, notify, navigate } = useApp();
  const remindersRef = useRef<Reminder[]>([]);

  const act = useCallback(
    (action: string) => {
      if (action === "snap-first") navigate({ screen: "snap", firstMeal: true });
      else if (action === "log") navigate({ tab: "log" });
      else if (action === "eat") navigate({ screen: "eat" });
      else navigate({ tab: "today" });
    },
    [navigate],
  );

  // Load the routine now, every 15 minutes, and whenever it is rebuilt.
  useEffect(() => {
    let alive = true;
    const refresh = () =>
      loadSchedule(userId)
        .then((plan) => alive && (remindersRef.current = remindersFor(plan, profile.user.name)))
        .catch(() => alive && (remindersRef.current = []));
    void refresh();
    const timer = setInterval(refresh, 15 * 60_000);
    window.addEventListener("bbm:plan", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("bbm:plan", refresh);
    };
  }, [userId, profile.user.name]);

  // Check for due reminders every 20 seconds. Polling survives the device sleeping, unlike long timers.
  useEffect(() => {
    const tick = () => {
      const prefs = loadPrefs();
      if (!prefs.enabled) return;
      const now = Date.now();
      for (const reminder of remindersRef.current) {
        const due = reminder.at.getTime();
        if (due > now || now - due > 10 * 60_000 || wasFired(reminder.id) || !prefs[reminder.kind]) continue;
        if (reminder.kind === "first-meal" && getFirstMeal()) continue;
        markFired(reminder.id);
        notify({ title: reminder.title, body: reminder.body, tag: "ILMU reminder", onTap: () => act(reminder.action) });
        if (document.hidden) void showSystemNotification(reminder);
      }
    };
    tick();
    const timer = setInterval(tick, 20_000);
    return () => clearInterval(timer);
  }, [notify, act]);

  // Tapping a system notification: the service worker posts the action, or opens /?reminder=action.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => e.data?.type === "reminder-action" && act(e.data.action);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const fromUrl = new URLSearchParams(location.search).get("reminder");
    if (fromUrl) {
      act(fromUrl);
      history.replaceState(null, "", location.pathname);
    }
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [act]);

  return null;
}

// ------------------------------------------------------------------ banners

function BannerStack({ banners, onDismiss }: { banners: (Banner & { id: number })[]; onDismiss: (id: number) => void }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => setRoot(document.getElementById("overlay-root")), []);
  if (!root || banners.length === 0) return null;
  const banner = banners[banners.length - 1];
  return createPortal(<BannerCard key={banner.id} banner={banner} onDismiss={() => onDismiss(banner.id)} />, root);
}

function BannerCard({ banner, onDismiss }: { banner: Banner; onDismiss: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const startY = useRef<number | null>(null);

  const close = useCallback(() => {
    setLeaving(true);
    setTimeout(onDismiss, 260);
  }, [onDismiss]);

  useEffect(() => {
    const timer = setTimeout(close, 6500);
    return () => clearTimeout(timer);
  }, [close]);

  return (
    <div className="pointer-events-auto absolute inset-x-2.5 z-[70]" style={{ top: "var(--banner-top, 10px)" }}>
      <button
        onClick={() => {
          banner.onTap?.();
          close();
        }}
        onPointerDown={(e) => (startY.current = e.clientY)}
        onPointerUp={(e) => startY.current !== null && e.clientY - startY.current < -20 && close()}
        role="status"
        aria-live="polite"
        className={cx(
          "block w-full border border-foreground bg-popover/95 p-3 text-left text-popover-foreground shadow-[0_18px_40px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md",
          leaving ? "-translate-y-[130%] opacity-0 transition-all duration-300" : "animate-banner-in",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="flex size-5 items-center justify-center bg-primary text-primary-foreground">
            <SparkIcon size={13} />
          </span>
          <span className="text-xs font-medium text-muted-foreground">{banner.tag ?? "ILMU"}</span>
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">now</span>
        </div>
        <p className="mt-1.5 text-[15px] font-semibold leading-tight">{banner.title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{banner.body}</p>
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ tab bar

const TABS: { tab: Tab; label: string; Icon: typeof TodayIcon; slot: number }[] = [
  { tab: "today", label: "Today", Icon: TodayIcon, slot: 0 },
  { tab: "log", label: "Log", Icon: CalendarIcon, slot: 1 },
  { tab: "chat", label: "ILMU", Icon: ChatIcon, slot: 3 },
  { tab: "me", label: "Me", Icon: UserIcon, slot: 4 },
];

function TabBar({ tab }: { tab: Tab }) {
  const { navigate } = useApp();
  const active = TABS.find((t) => t.tab === tab)?.slot ?? 0;
  const item = ({ tab: t, label, Icon }: (typeof TABS)[number]) => (
    <button
      key={t}
      onClick={() => navigate({ tab: t })}
      aria-current={tab === t ? "page" : undefined}
      className={cx(
        "pressable relative flex flex-1 flex-col items-center gap-1 pt-2.5 pb-1",
        tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon size={22} className={cx("transition-transform duration-300", tab === t && "-translate-y-0.5")} />
      <span className="text-xs font-medium">{label}</span>
    </button>
  );
  return (
    <nav className="relative z-40 flex shrink-0 border-t border-foreground bg-background pb-[max(env(safe-area-inset-bottom),18px)]">
      {/* sliding indicator */}
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 flex h-0.5 w-1/5 justify-center transition-transform duration-500 ease-[cubic-bezier(0.2,0.9,0.3,1.15)]"
        style={{ transform: `translateX(${active * 100}%)` }}
      >
        <span className="h-full w-1/2 bg-foreground" />
      </span>
      {TABS.slice(0, 2).map(item)}
      <div className="flex flex-1 items-start justify-center">
        <button
          onClick={() => navigate({ screen: "snap" })}
          aria-label="Snap your plate"
          className="pressable group relative mt-1.5 flex h-11 w-14 items-center justify-center bg-primary text-primary-foreground"
        >
          <CameraIcon size={24} className="transition-transform duration-300 group-hover:scale-110" />
        </button>
      </div>
      {TABS.slice(2).map(item)}
    </nav>
  );
}
