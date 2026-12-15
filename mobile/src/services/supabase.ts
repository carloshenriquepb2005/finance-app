import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const demoMode = process.env.EXPO_PUBLIC_DEMO_MODE === "true";

if (!demoMode && (!url || !key))
  throw new Error(
    "Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  );

const secureStorage = {
  getItem: (storageKey: string) => SecureStore.getItemAsync(storageKey),
  setItem: (storageKey: string, value: string) =>
    SecureStore.setItemAsync(storageKey, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  removeItem: (storageKey: string) => SecureStore.deleteItemAsync(storageKey),
};

// SecureStore is native-only. Using it on web causes the auth client to crash
// before the first screen is rendered.
const authStorage = Platform.OS === "web" ? AsyncStorage : secureStorage;

export const supabase = createClient(
  url ?? "https://demo.invalid",
  key ?? "demo-publishable-key-placeholder",
  {
    auth: {
      storage: authStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === "web",
    },
  },
);

export { demoMode };
