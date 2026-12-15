import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../src/components/screen-state";
import { api } from "../src/services/api";
import { registerForPushNotifications } from "../src/services/notifications";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { radius, spacing } from "../src/theme/tokens";
import type { NotificationPreferences } from "../src/types/api";
import { goBackOr } from "../src/utils/navigation";

const demoPreferences: NotificationPreferences = {
  enabled: true,
  bills: true,
  budgets: true,
  goals: true,
  subscriptions: true,
  preferredHour: 9,
};

const labels: {
  key: keyof Pick<
    NotificationPreferences,
    "bills" | "budgets" | "goals" | "subscriptions"
  >;
  title: string;
  body: string;
}[] = [
  {
    key: "bills",
    title: "Contas e faturas",
    body: "Vencimentos próximos e atrasos.",
  },
  {
    key: "budgets",
    title: "Orçamentos",
    body: "Avisos ao atingir os limites definidos.",
  },
  { key: "goals", title: "Metas", body: "Marcos e lembretes de contribuição." },
  {
    key: "subscriptions",
    title: "Assinatura",
    body: "Mudanças importantes no Finora Premium.",
  },
];

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const preferences = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoPreferences)
        : api<NotificationPreferences>("/notifications/preferences"),
  });
  const update = useMutation({
    mutationFn: (data: Partial<NotificationPreferences>) =>
      demoMode
        ? Promise.resolve({ ...demoPreferences, ...data })
        : api<NotificationPreferences>("/notifications/preferences", {
            method: "PATCH",
            body: JSON.stringify(data),
          }),
    onSuccess: (data) =>
      queryClient.setQueryData(["notification-preferences"], data),
    onError: (error: Error) =>
      Alert.alert("Não foi possível salvar", error.message),
  });

  if (preferences.isLoading) return <LoadingState />;
  if (!preferences.data || preferences.isError)
    return (
      <ErrorState
        message="Não foi possível carregar as preferências."
        retry={() => void preferences.refetch()}
      />
    );
  const data = preferences.data;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable onPress={() => goBackOr("/(tabs)/profile")} accessibilityLabel="Voltar">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Notificações</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Permitir lembretes
              </Text>
              <Text style={[styles.rowBody, { color: colors.textMuted }]}>
                Controle geral das notificações financeiras.
              </Text>
            </View>
            <Switch
              value={data.enabled}
              onValueChange={(enabled) => update.mutate({ enabled })}
              trackColor={{ true: colors.primary }}
            />
          </View>
          {labels.map((item) => (
            <View
              key={item.key}
              style={[
                styles.row,
                { borderTopColor: colors.border, borderTopWidth: 1 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.rowBody, { color: colors.textMuted }]}>
                  {item.body}
                </Text>
              </View>
              <Switch
                disabled={!data.enabled}
                value={data[item.key]}
                onValueChange={(value) => update.mutate({ [item.key]: value })}
                trackColor={{ true: colors.primary }}
              />
            </View>
          ))}
        </View>
        {!demoMode ? (
          <Pressable
            style={[styles.button, { backgroundColor: colors.primary }]}
            onPress={() =>
              void registerForPushNotifications()
                .then(() =>
                  Alert.alert(
                    "Tudo certo",
                    "Este dispositivo receberá os lembretes permitidos.",
                  ),
                )
                .catch((error: Error) =>
                  Alert.alert("Notificações", error.message),
                )
            }
          >
            <Text style={styles.buttonText}>Ativar neste dispositivo</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.lg,
  },
  title: { fontSize: 19, fontWeight: "800" },
  content: { padding: spacing.lg, paddingTop: 0 },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
  },
  row: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rowTitle: { fontWeight: "800", fontSize: 14 },
  rowBody: { fontSize: 12, lineHeight: 18, marginTop: 3 },
  button: {
    marginTop: spacing.lg,
    borderRadius: radius.lg,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#FFF", fontWeight: "800" },
});
