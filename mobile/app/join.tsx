import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { LoadingState } from "../src/components/screen-state";
import { Button, Card, ErrorText, Screen } from "../src/components/ui";
import { copy } from "../src/i18n/family";
import { api } from "../src/services/api";
import { pendingInviteKey } from "../src/services/pending-invite";
import { useAuth } from "../src/providers/auth-provider";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";

const t = copy.family.join;

export default function JoinFamilyScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { session, loading } = useAuth();
  const { colors } = useTheme();
  const client = useQueryClient();
  const [stored, setStored] = useState(false);
  const signedOut = !loading && !session && !demoMode;

  useEffect(() => {
    // Keep the invite across sign-in / sign-up; the tabs layout picks it up.
    if (signedOut && code)
      void AsyncStorage.setItem(pendingInviteKey, code).then(() =>
        setStored(true),
      );
    if (!signedOut && !loading) void AsyncStorage.removeItem(pendingInviteKey);
  }, [code, loading, signedOut]);

  const preview = useQuery({
    queryKey: ["invite-preview", code],
    enabled: Boolean(code) && Boolean(session),
    retry: false,
    queryFn: () =>
      api<{ familyName: string }>("/families/invites/preview", {
        method: "POST",
        body: JSON.stringify({ token: code }),
      }),
  });
  const accept = useMutation({
    mutationFn: () =>
      api("/families/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token: code }),
      }),
    onSuccess: async () => {
      await client.invalidateQueries();
      router.replace("/(tabs)/family");
    },
  });

  if (!code || demoMode) return <Redirect href="/" />;
  if (loading || (signedOut && !stored)) return <LoadingState />;
  if (signedOut) return <Redirect href="/(auth)/sign-in" />;
  if (preview.isLoading) return <LoadingState />;
  return (
    <Screen title={t.title} back="/(tabs)">
      <ErrorText error={preview.error} />
      {preview.data ? (
        <Card>
          <Text style={{ color: colors.textMuted }}>{t.invitedTo}</Text>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>
            {preview.data.familyName}
          </Text>
          <Text style={{ color: colors.text }}>{t.consent}</Text>
          <ErrorText error={accept.error} />
          <Button
            label={t.accept}
            disabled={accept.isPending}
            onPress={() => accept.mutate()}
          />
        </Card>
      ) : null}
      <Button
        label={t.decline}
        variant="soft"
        onPress={() => router.replace("/(tabs)")}
      />
    </Screen>
  );
}
