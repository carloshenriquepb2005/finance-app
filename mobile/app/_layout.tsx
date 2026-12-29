import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProviders } from "../src/providers/app-providers";
import { useAuth } from "../src/providers/auth-provider";
import { BiometricGate } from "../src/components/biometric-gate";
import { LoadingState } from "../src/components/screen-state";
import { common } from "../src/i18n/common";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";

export const unstable_settings = {
  initialRouteName: "index",
};

function Navigation() {
  const { colors, isDark } = useTheme();
  const { session, loading } = useAuth();
  if (loading) return <LoadingState label={common.loadingMessages.session} />;
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "fade",
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="join" />
        <Stack.Screen name="reset-password" />
        <Stack.Protected guard={!session && !demoMode}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(session) || demoMode}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="new-entry"
            options={{ presentation: "modal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="ai"
            options={{ presentation: "modal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen name="month" />
          <Stack.Screen name="import" />
          <Stack.Screen name="statement/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="accounts" />
          <Stack.Screen name="settings/[section]" />
          <Stack.Screen name="transaction/[id]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <BiometricGate>
        <Navigation />
      </BiometricGate>
    </AppProviders>
  );
}
