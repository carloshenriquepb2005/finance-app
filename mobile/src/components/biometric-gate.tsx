import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useState, type PropsWithChildren } from "react";
import { Platform, Text, View } from "react-native";
import { authCopy } from "../i18n/auth";
import { useAuth } from "../providers/auth-provider";
import { useTheme } from "../theme/theme-provider";
import { spacing, typography } from "../theme/tokens";
import { Button } from "./ui";

/** Asks for the fingerprint/face when the app opens, if the person turned it on in Settings. */
export function BiometricGate({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const { session, signOut } = useAuth();
  const t = authCopy.lock;
  // null = still reading the setting.
  const [required, setRequired] = useState<boolean | null>(
    Platform.OS === "web" ? false : null,
  );
  const [unlocked, setUnlocked] = useState(false);

  const unlock = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: t.prompt,
      cancelLabel: authCopy.lock.signOut,
    });
    if (result.success) setUnlocked(true);
  }, [t.prompt]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    void AsyncStorage.getItem("finora.biometricEnabled").then((saved) =>
      setRequired(saved === "true"),
    );
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prompts the system dialog, then unlocks
    if (required && session && !unlocked) void unlock();
  }, [required, session, unlocked, unlock]);

  if (!session || required === false || unlocked) return <>{children}</>;
  if (required === null) return null;
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xl,
        gap: spacing.md,
      }}
    >
      <Text style={{ color: colors.text, fontSize: typography.headline, fontWeight: "800" }}>
        {t.title}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.body, textAlign: "center" }}>
        {t.body}
      </Text>
      <Button label={t.unlock} onPress={() => void unlock()} />
      <Button label={t.signOut} variant="soft" onPress={() => void signOut()} />
    </View>
  );
}
