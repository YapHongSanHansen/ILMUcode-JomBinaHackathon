import { createContext, useContext } from "react";
import type { Profile } from "./api.ts";

export type Tab = "today" | "log" | "chat" | "me";
export type Screen = null | "snap" | "kept" | "routine" | "eat";
export type Route = {
  tab: Tab;
  screen: Screen;
  /** Snap opened from the "first meal" reminder: frame the result as the day's first-meal check. */
  firstMeal?: boolean;
};

export type Banner = {
  title: string;
  body: string;
  /** Short label shown in the banner's top row, like "Reminder" or "Saved". */
  tag?: string;
  onTap?: () => void;
};

export type AppState = {
  userId: string;
  profile: Profile;
  setProfile: (profile: Profile) => void;
  navigate: (to: Partial<Route>) => void;
  /** Close a pushed screen and return to the tab underneath. */
  back: () => void;
  route: Route;
  theme: "light" | "dark";
  toggleTheme: () => void;
  signOut: () => void;
  /** Drop an iOS-style banner from the top of the screen. */
  notify: (banner: Banner) => void;
  /** Open the ILMU chat and send this message straight away. */
  askIlmu: (message: string) => void;
  pendingAsk: string | null;
  clearPendingAsk: () => void;
};

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppContext");
  return value;
}
