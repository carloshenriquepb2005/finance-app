import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { api } from "../../src/services/api";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import type { Profile, Transaction } from "../../src/types/api";
import { formatCurrency, parseCurrencyInput } from "../../src/utils/currency";
import { goBackOr } from "../../src/utils/navigation";
import { confirmAction } from "../../src/components/ui";
import { formatDate } from "../../src/services/family";

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("0.00");
  const query = useQuery({
    queryKey: ["transaction", id],
    enabled: Boolean(id),
    queryFn: () => api<Transaction>(`/transactions/${id}`),
  });
  const profile = useQuery({
    queryKey: ["profile"],
    enabled: !demoMode,
    queryFn: () => api<Profile>("/profile"),
  });
  const refreshLists = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["transactions"] }),
      client.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  };
  const update = useMutation({
    mutationFn: () =>
      api<Transaction>(`/transactions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ description: description.trim(), amount }),
      }),
    onSuccess: async (item) => {
      client.setQueryData(["transaction", id], item);
      await refreshLists();
      setEditing(false);
    },
  });
  const duplicate = useMutation({
    mutationFn: () => api(`/transactions/${id}/duplicate`, { method: "POST" }),
    onSuccess: async () => {
      await refreshLists();
      Alert.alert(
        "Movimentação duplicada",
        "Uma nova movimentação foi criada com a data de hoje.",
      );
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/transactions/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refreshLists();
      goBackOr("/(tabs)/transactions");
    },
  });
  if (demoMode)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message="A edição fica disponível ao conectar sua conta."
          retry={() => goBackOr("/(tabs)/transactions")}
        />
      </SafeAreaView>
    );
  if (query.isLoading) return <LoadingState />;
  if (query.isError || !query.data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={query.error?.message ?? "Movimentação não encontrada."}
          retry={() => void query.refetch()}
        />
      </SafeAreaView>
    );
  const item = query.data;
  const beginEdit = () => {
    setDescription(item.description);
    setAmount(item.amount);
    setEditing(true);
  };
  const error = update.error ?? duplicate.error ?? remove.error;
  // Family members can read some of each other's rows; only the owner edits.
  const own = Boolean(profile.data) && item.userId === profile.data?.id;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goBackOr("/(tabs)/transactions")}
          accessibilityLabel="Voltar"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Detalhes</Text>
        {own ? (
          <Pressable
            onPress={beginEdit}
            accessibilityLabel="Editar movimentação"
          >
            <Ionicons name="create-outline" size={24} color={colors.primary} />
          </Pressable>
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={{ color: colors.textMuted }}>
            {item.type === "INCOME" ? "Receita" : "Despesa"}
          </Text>
          {editing ? (
            <>
              <TextInput
                value={description}
                onChangeText={setDescription}
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
              />
              <TextInput
                value={amount.replace(".", ",")}
                onChangeText={(value) => setAmount(parseCurrencyInput(value))}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
              />
              <View style={styles.actions}>
                <Pressable
                  onPress={() => setEditing(false)}
                  style={[styles.button, { borderColor: colors.border }]}
                >
                  <Text style={{ color: colors.text }}>Cancelar</Text>
                </Pressable>
                <Pressable
                  disabled={
                    description.trim().length < 2 ||
                    Number(amount) <= 0 ||
                    update.isPending
                  }
                  onPress={() => update.mutate()}
                  style={[styles.button, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: "#FFF", fontWeight: "800" }}>
                    Salvar
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.description, { color: colors.text }]}>
                {item.description}
              </Text>
              <Text
                style={[
                  styles.amount,
                  {
                    color:
                      item.type === "INCOME" ? colors.success : colors.danger,
                  },
                ]}
              >
                {item.type === "INCOME" ? "+" : "-"}{" "}
                {formatCurrency(item.amount)}
              </Text>
              <Text style={{ color: colors.textMuted }}>
                {formatDate(item.transactionDate)} ·{" "}
                {item.status === "PENDING" ? "Pendente" : "Pago"}
              </Text>
            </>
          )}
        </View>
        {error ? (
          <Text
            accessibilityRole="alert"
            style={{ color: colors.danger, textAlign: "center" }}
          >
            {error.message}
          </Text>
        ) : null}
        {own ? (
          <>
            <Pressable
              disabled={duplicate.isPending}
              onPress={() => duplicate.mutate()}
              style={[styles.wideButton, { borderColor: colors.border }]}
            >
              <Ionicons name="copy-outline" color={colors.primary} size={20} />
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                Duplicar movimentação
              </Text>
            </Pressable>
            <Pressable
              disabled={remove.isPending}
              onPress={() =>
                confirmAction(
                  "Excluir movimentação? O saldo da conta será recalculado.",
                  () => remove.mutate(),
                )
              }
              style={[styles.wideButton, { borderColor: colors.danger }]}
            >
              <Ionicons name="trash-outline" color={colors.danger} size={20} />
              <Text style={{ color: colors.danger, fontWeight: "700" }}>
                Excluir
              </Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 17, fontWeight: "800" },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    padding: spacing.xl,
    borderWidth: 1,
    borderRadius: radius.xl,
    gap: spacing.md,
  },
  description: { fontSize: 22, fontWeight: "800" },
  amount: { fontSize: 30, fontWeight: "900" },
  input: {
    height: 52,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    fontSize: 16,
  },
  actions: { flexDirection: "row", gap: spacing.sm },
  button: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  wideButton: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
});
