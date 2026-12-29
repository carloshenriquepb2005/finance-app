import { router, type Href } from "expo-router";

/**
 * Closes a pushed screen when history exists and uses a deterministic route
 * when the screen was opened from a deep link or after a development reload.
 */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Tabs that are not on the phone's bar: they open from inside another tab. */
export type InnerTab = "transactions" | "planning" | "cards";
export type Tab = InnerTab | "index" | "sheet" | "family" | "profile";

const TAB_HREF: Record<Tab, Href> = {
  index: "/(tabs)",
  sheet: "/(tabs)/sheet",
  family: "/(tabs)/family",
  profile: "/(tabs)/profile",
  transactions: "/(tabs)/transactions",
  planning: "/(tabs)/planning",
  cards: "/(tabs)/cards",
};

const DEFAULT_ORIGIN: Record<InnerTab, Tab> = {
  transactions: "index",
  planning: "profile",
  cards: "profile",
};
/** Which tab each inner tab was opened from, so "back" returns there. */
const origins: Record<InnerTab, Tab> = { ...DEFAULT_ORIGIN };

export function openInnerTab(tab: InnerTab, from: Tab) {
  origins[tab] = from;
  router.navigate(TAB_HREF[tab]);
}

/** The desktop sidebar opens inner tabs directly: there is no origin then. */
export function resetTabOrigin(tab: InnerTab) {
  origins[tab] = DEFAULT_ORIGIN[tab];
}

/** Same destination for the phone's back button and the arrow on screen. */
export function backFromTab(tab: InnerTab) {
  router.navigate(TAB_HREF[origins[tab]]);
}
