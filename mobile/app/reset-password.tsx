import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Text } from "react-native";
import { useToast } from "../src/components/toast";
import { Button, ErrorText, Field, Screen } from "../src/components/ui";
import { authCopy } from "../src/i18n/auth";
import { useAuth } from "../src/providers/auth-provider";
import { supabase } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";

/** The recovery link carries the tokens in the URL fragment (native only; web is automatic). */
function tokensFrom(url: string | null) {
  if (!url) return null;
  const params = new URLSearchParams(url.split("#")[1] ?? "");
  const access = params.get("access_token");
  const refresh = params.get("refresh_token");
  return access && refresh ? { access_token: access, refresh_token: refresh } : null;
}

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const toast = useToast();
  const t = authCopy.reset;
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const apply = (url: string | null) => {
      const tokens = tokensFrom(url);
      if (tokens) void supabase.auth.setSession(tokens);
    };
    void Linking.getInitialURL().then(apply);
    const subscription = Linking.addEventListener("url", ({ url }) => apply(url));
    return () => subscription.remove();
  }, []);

  const save = async () => {
    setError(null);
    if (password.length < 8) return setError(t.short);
    if (password !== repeat) return setError(t.mismatch);
    setBusy(true);
    const result = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (result.error) return setError(t.failed);
    toast(t.done);
    router.replace("/(tabs)");
  };

  return (
    <Screen title={t.title}>
      <Text style={{ color: colors.textMuted }}>
        {session ? t.body : t.waiting}
      </Text>
      <Field
        label={t.password}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
      />
      <Field
        label={t.confirm}
        value={repeat}
        onChangeText={setRepeat}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
      />
      <ErrorText error={error} />
      <Button
        label={busy ? "…" : t.save}
        disabled={busy || !session || password.length === 0}
        onPress={() => void save()}
      />
    </Screen>
  );
}
