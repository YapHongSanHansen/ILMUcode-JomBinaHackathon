import { type ReactNode, useEffect, useState } from "react";
import { hhmm } from "../time.ts";

/** True on screens wide enough to show the app inside a drawn phone. Real phones get the app full-screen. */
export function useFramed(): boolean {
  const query = "(min-width: 640px) and (pointer: fine), (min-width: 900px)";
  const [framed, setFramed] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setFramed(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return framed;
}

function StatusBar() {
  const [time, setTime] = useState(() => hhmm());
  useEffect(() => {
    const timer = setInterval(() => setTime(hhmm()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[60] flex h-[54px] items-center justify-between px-8 pt-1 text-foreground">
      <span className="w-16 text-center text-[16px] font-semibold tabular">{time}</span>
      <span className="absolute left-1/2 top-[11px] h-[35px] w-[124px] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex w-16 items-center justify-center gap-1.5">
        {/* signal */}
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true">
          <rect x="0" y="8" width="3" height="4" rx="0.7" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="0.7" />
          <rect x="10" y="3" width="3" height="9" rx="0.7" />
          <rect x="15" y="0" width="3" height="12" rx="0.7" />
        </svg>
        {/* battery */}
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
          <rect x="0.5" y="0.5" width="22" height="11" rx="3" stroke="currentColor" opacity="0.4" />
          <rect x="2" y="2" width="17" height="8" rx="1.6" fill="currentColor" />
          <path d="M24 4v4c.8-.3 1.3-1.1 1.3-2S24.8 4.3 24 4z" fill="currentColor" opacity="0.4" />
        </svg>
      </span>
    </div>
  );
}

/**
 * On desktop, draws an iPhone-proportioned device (393 x 852) around the app, scaled to fit the window.
 * On a phone, renders the app edge to edge and leans on the real safe-area insets.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const framed = useFramed();

  if (!framed) {
    return (
      <div
        className="relative flex h-dvh flex-col overflow-hidden bg-background pt-[env(safe-area-inset-top)]"
        style={{ "--banner-top": "calc(env(safe-area-inset-top) + 8px)" } as React.CSSProperties}
      >
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center gap-16 bg-[radial-gradient(circle_at_30%_20%,oklch(0.93_0_0),oklch(0.86_0_0))] p-6 dark:bg-[radial-gradient(circle_at_30%_20%,oklch(0.26_0.004_107),oklch(0.12_0.004_107))]">
      <aside className="hidden max-w-xs lg:block">
        <p className="text-[13px] font-medium text-muted-foreground">ILMU Hackathon · PWA preview</p>
        <h1 className="mt-3 font-serif text-5xl leading-[1.02]">Bila-Bila Makan</h1>
        <p className="mt-4 text-muted-foreground">
          Keep the Malaysian food you love. ILMU plans <em className="font-serif text-foreground">when</em> you eat, not what.
        </p>
        <p className="mt-8 border-t border-foreground pt-3 text-[13px] font-medium text-muted-foreground">
          Open this page on your phone and add it to your home screen for the real app.
        </p>
      </aside>

      <div
        className="relative shrink-0 rounded-[64px] bg-[#111] p-[12px] shadow-[0_0_0_2px_#3a3a3a,0_40px_80px_-20px_rgba(0,0,0,0.45)]"
        style={{ height: "min(876px, calc(100dvh - 48px))", width: "calc(min(876px, 100dvh - 48px) * 417 / 876)" }}
      >
        {/* side buttons */}
        <span className="absolute -left-[3px] top-[17%] h-8 w-[3px] rounded-l bg-[#2a2a2a]" />
        <span className="absolute -left-[3px] top-[24%] h-14 w-[3px] rounded-l bg-[#2a2a2a]" />
        <span className="absolute -left-[3px] top-[32%] h-14 w-[3px] rounded-l bg-[#2a2a2a]" />
        <span className="absolute -right-[3px] top-[27%] h-20 w-[3px] rounded-r bg-[#2a2a2a]" />

        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[52px] bg-background pt-[54px]" style={{ transform: "translateZ(0)", "--banner-top": "52px" } as React.CSSProperties}>
          <StatusBar />
          {children}
          <span className="pointer-events-none absolute bottom-2 left-1/2 z-[60] h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-foreground" />
        </div>
      </div>
    </div>
  );
}
