import { router, type Href } from "expo-router";

/**
 * Closes a pushed screen when history exists and uses a deterministic route
 * when the screen was opened from a deep link or after a development reload.
 */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
