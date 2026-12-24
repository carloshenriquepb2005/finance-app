import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { LoadingState } from "../src/components/screen-state";
import { common } from "../src/i18n/common";
import { Button, Card, Screen } from "../src/components/ui";
import { copy } from "../src/i18n/family";
import { useAuth } from "../src/providers/auth-provider";
import { pendingInviteKey } from "../src/services/pending-invite";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { spacing, typography } from "../src/theme/tokens";

const t = copy.family.join;

/** A phone browser (the link was opened outside the app). */
const phoneBrowser = () =>
  Platform.OS === "web" &&
  typeof navigator !== "undefined" &&
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/**
 * Where invite links land. The code is kept across sign-in / sign-up and the
 * app then asks, in a dialog, whether to join (see PendingInviteDialog).
 */
export default function JoinFamilyScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { session, loading } = useAuth();
  const { colors } = useTheme();
  const [stored, setStored] = useState(false);
  const [stayOnWeb, setStayOnWeb] = useState(!phoneBrowser());

  useEffect(() => {
    if (!code || demoMode) return;
    void AsyncStorage.setItem(pendingInviteKey, code).then(() => setStored(true));
  }, [code]);

  if (!code || demoMode) return <Redirect href="/" />;
  if (!stayOnWeb)
    return (
      <Screen title={copy.family.title}>
        <Card>
          <View style={{ alignItems: "center", gap: spacing.sm }}>
            <Ionicons name="people-circle-outline" size={64} color={colors.primary} />
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.title, textAlign: "center" }}>
              {t.webTitle}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.body, textAlign: "center" }}>
              {t.webHint}
            </Text>
          </View>
          <Button
            label={t.openApp}
            onPress={() => {
              window.location.href = `finora://join?code=${encodeURIComponent(code)}`;
            }}
          />
          <Button label={t.continueWeb} variant="soft" onPress={() => setStayOnWeb(true)} />
        </Card>
      </Screen>
    );
  if (loading || !stored) return <LoadingState label={common.loadingMessages.invite} />;
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  return <Redirect href="/(tabs)" />;
}

