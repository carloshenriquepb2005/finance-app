import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { LoadingState } from "../src/components/screen-state";
import { common } from "../src/i18n/common";
import { useAuth } from "../src/providers/auth-provider";
import { demoMode } from "../src/services/supabase";

export default function Index() {
  const { session, loading } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem("finora.onboarded").then((value) =>
      setOnboarded(value === "true"),
    );
  }, []);
  if (loading || onboarded === null) return <LoadingState label={common.loadingMessages.app} />;
  if (!onboarded) return <Redirect href="/onboarding" />;
  if (!session && !demoMode) return <Redirect href="/(auth)/sign-in" />;
  return <Redirect href="/(tabs)" />;
}
