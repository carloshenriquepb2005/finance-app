import type { ExpoConfig, ConfigContext } from "expo/config";

// Invite links (https://<site>/join?code=...) open the app on Android.
const webHost = (() => {
  try {
    return process.env.EXPO_PUBLIC_WEB_URL
      ? new URL(process.env.EXPO_PUBLIC_WEB_URL).host
      : null;
  } catch {
    return null;
  }
})();

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: process.env.EXPO_PUBLIC_APP_NAME ?? "Finora",
  slug: "finora",
  version: "1.0.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  scheme: "finora",
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-sharing",
    [
      "expo-local-authentication",
      { faceIDPermission: "Use o Face ID para proteger seus dados no Finora." },
    ],
    [
      "expo-notifications",
      { color: "#5B5CE2", defaultChannel: "financial-reminders" },
    ],
    // O Android bloqueia HTTP sem TLS; só liberamos quando a API é http:// (rede local).
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: (process.env.EXPO_PUBLIC_API_URL ?? "").startsWith("http://"),
        },
      },
    ],
  ],
  experiments: { typedRoutes: true },
  android: {
    package: process.env.ANDROID_PACKAGE_NAME ?? "br.com.finora.familia",
    versionCode: 1,
    adaptiveIcon: { backgroundColor: "#5B5CE2" },
    permissions: ["USE_BIOMETRIC", "POST_NOTIFICATIONS"],
    intentFilters: webHost
      ? [
          {
            action: "VIEW",
            autoVerify: true,
            data: [{ scheme: "https", host: webHost, pathPrefix: "/join" }],
            category: ["BROWSABLE", "DEFAULT"],
          },
        ]
      : undefined,
  },
  ios: {
    bundleIdentifier:
      process.env.IOS_BUNDLE_IDENTIFIER ?? "com.yourcompany.finora",
    supportsTablet: true,
  },
  // The EAS CLI does not read .env, so the (public) project ID needs a default here.
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID || "5d4b4fd2-14da-47b0-a689-353aceeb681a" },
  },
  runtimeVersion: { policy: "appVersion" },
  updates: { fallbackToCacheTimeout: 0 },
});
