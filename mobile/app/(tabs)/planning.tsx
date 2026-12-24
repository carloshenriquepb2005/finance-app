import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { confirmAction } from "../../src/components/ui";
import { SurfaceCard } from "../../src/components/surface-card";
import { demoBudgets, demoGoals } from "../../src/constants/demo";
import { api } from "../../src/services/api";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import type { Budget, FinancialGoal } from "../../src/types/api";
import { formatCurrency, parseMoneyInput } from "../../src/utils/currency";
import { localMonth } from "../../src/utils/date";

/** First day of the person's current month, recomputed on every render. */
function monthStart() {
  return new Date(`${localMonth()}-01T00:00:00.000Z`);
}

export default function PlanningScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const currentMonth = monthStart();
  const [modal, setModal] = useState<"budget" | "goal" | "contribution" | null>(
    null,
  );
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [goalId, setGoalId] = useState("");
  const budgets = useQuery({
    queryKey: ["budgets", currentMonth.toISOString()],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoBudgets)
        : api<Budget[]>(
            `/budgets?month=${encodeURIComponent(currentMonth.toISOString())}`,
          ),
  });
  const goals = useQuery({
    queryKey: ["financial-goals"],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoGoals)
        : api<FinancialGoal[]>("/financial-goals"),
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () =>
      demoMode
        ? Promise.resolve([] as { id: string; name: string; type: string }[])
        : api<{ id: string; name: string; type: string }[]>("/categories"),
  });
  const mutation = useMutation({
    mutationFn: async () => {
      if (demoMode) return;
      const normalizedAmount = parseMoneyInput(amount);
      if (modal === "budget")
        return api("/budgets", {
          method: "POST",
          body: JSON.stringify({
            categoryId,
            month: currentMonth.toISOString(),
            limit: normalizedAmount,
          }),
        });
      if (modal === "goal")
        return api("/financial-goals", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            targetAmount: normalizedAmount,
            icon: "flag-outline",
            color: "#6C5CE7",
          }),
        });
      return api(`/financial-goals/${goalId}/contributions`, {
        method: "POST",
        body: JSON.stringify({
          amount: normalizedAmount,
          date: new Date().toISOString(),
        }),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        budgets.refetch(),
        goals.refetch(),
        client.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      setModal(null);
      setName("");
      setAmount("");
      setCategoryId("");
      setGoalId("");
    },
  });
  const removeBudget = useMutation({
    mutationFn: (id: string) => api(`/budgets/${id}`, { method: "DELETE" }),
    onSuccess: () => budgets.refetch(),
  });

  if (budgets.isLoading || goals.isLoading) return <LoadingState />;
  if (budgets.isError || goals.isError)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message="Não foi possível carregar seu planejamento."
          retry={() => {
            void budgets.refetch();
            void goals.refetch();
          }}
        />
      </SafeAreaView>
    );

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Planejamento</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Transforme intenção em progresso.
        </Text>
        <View style={styles.sectionHeader}>
          <Text style={[styles.section, { color: colors.text }]}>
            Limites de gastos
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Criar limite de gastos"
            hitSlop={10}
            onPress={() => setModal("budget")}
          >
            <Ionicons name="add-circle" size={27} color={colors.primary} />
          </Pressable>
        </View>
        {(budgets.data ?? []).length === 0 ? (
          <SurfaceCard>
            <Text style={{ color: colors.textMuted }}>
              Nenhum limite de gastos criado para este mês.
            </Text>
          </SurfaceCard>
        ) : (
          budgets.data?.map((budget) => {
            const percentage = Math.max(0, Math.min(budget.percentage, 100));
            const stateColor =
              budget.state === "EXCEEDED"
                ? colors.danger
                : budget.state === "NEAR_LIMIT" || budget.state === "ATTENTION"
                  ? colors.warning
                  : colors.success;
            return (
              <View key={budget.id}>
                <SurfaceCard>
                  <View style={styles.line}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {budget.category.name}
                      </Text>
                      <Text style={{ color: colors.textMuted, marginTop: 4 }}>
                        {formatCurrency(budget.spent)} de{" "}
                        {formatCurrency(budget.limit)}
                      </Text>
                    </View>
                    <View style={styles.budgetActions}>
                      <Text style={{ color: stateColor, fontWeight: "800" }}>
                        {budget.percentage}%
                      </Text>
                      <Pressable
                        accessibilityLabel={`Excluir limite de gastos de ${budget.category.name}`}
                        disabled={removeBudget.isPending}
                        hitSlop={10}
                        onPress={() =>
                          confirmAction(
                            "Excluir este limite de gastos? Seus lançamentos não serão apagados.",
                            () => removeBudget.mutate(budget.id),
                          )
                        }
                      >
                        <Ionicons
                          name="trash-outline"
                          size={19}
                          color={colors.danger}
                        />
                      </Pressable>
                    </View>
                  </View>
                  <View
                    style={[styles.track, { backgroundColor: colors.border }]}
                  >
                    <View
                      style={[
                        styles.progress,
                        {
                          width: `${percentage}%`,
                          backgroundColor: stateColor,
                        },
                      ]}
                    />
                  </View>
                </SurfaceCard>
              </View>
            );
          })
        )}
        <View style={styles.sectionHeader}>
          <Text style={[styles.section, { color: colors.text }]}>Metas</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Criar meta"
            hitSlop={10}
            onPress={() => setModal("goal")}
          >
            <Ionicons name="add-circle" size={27} color={colors.primary} />
          </Pressable>
        </View>
        {(goals.data ?? []).length === 0 ? (
          <SurfaceCard>
            <Text style={{ color: colors.textMuted }}>
              Você ainda não criou uma meta financeira.
            </Text>
          </SurfaceCard>
        ) : (
          goals.data?.map((goal) => {
            const rawPercentage =
              Number(goal.targetAmount) > 0
                ? (Number(goal.currentAmount) / Number(goal.targetAmount)) * 100
                : 0;
            const percentage = Math.max(0, Math.min(rawPercentage, 100));
            return (
              <Pressable
                key={goal.id}
                onPress={() => {
                  setGoalId(goal.id);
                  setModal("contribution");
                }}
              >
                <SurfaceCard>
                  <View style={styles.line}>
                    <View
                      style={[
                        styles.goalIcon,
                        { backgroundColor: `${goal.color}1A` },
                      ]}
                    >
                      <Ionicons
                        name={
                          (goal.icon as keyof typeof Ionicons.glyphMap) ??
                          "flag-outline"
                        }
                        size={23}
                        color={goal.color}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {goal.name}
                      </Text>
                      <Text style={{ color: colors.textMuted, marginTop: 4 }}>
                        {formatCurrency(goal.currentAmount)} de{" "}
                        {formatCurrency(goal.targetAmount)}
                      </Text>
                    </View>
                    <Text style={{ color: goal.color, fontWeight: "800" }}>
                      {Math.round(rawPercentage)}%
                    </Text>
                  </View>
                  <View
                    style={[styles.track, { backgroundColor: colors.border }]}
                  >
                    <View
                      style={[
                        styles.progress,
                        {
                          width: `${percentage}%`,
                          backgroundColor: goal.color,
                        },
                      ]}
                    />
                  </View>
                </SurfaceCard>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <Modal
        visible={modal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModal(null)}>
          <Pressable
            style={[styles.modal, { backgroundColor: colors.surface }]}
            onPress={() => undefined}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {modal === "budget"
                ? "Novo limite de gastos"
                : modal === "goal"
                  ? "Nova meta"
                  : "Adicionar valor à meta"}
            </Text>
            {modal === "goal" ? (
              <TextInput
                accessibilityLabel="Nome da meta"
                value={name}
                onChangeText={setName}
                placeholder="Nome da meta"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
              />
            ) : null}
            {modal === "budget" ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryOptions}
              >
                {(categories.data ?? [])
                  .filter((item) => item.type === "EXPENSE")
                  .map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => setCategoryId(item.id)}
                      style={[
                        styles.categoryChip,
                        {
                          borderColor:
                            categoryId === item.id
                              ? colors.primary
                              : colors.border,
                          backgroundColor:
                            categoryId === item.id
                              ? colors.primarySoft
                              : "transparent",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color:
                            categoryId === item.id
                              ? colors.primary
                              : colors.text,
                        }}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
              </ScrollView>
            ) : null}
            <TextInput
              accessibilityLabel="Valor"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border },
              ]}
            />
            {mutation.error ? (
              <Text style={{ color: colors.danger }}>
                {mutation.error.message}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setModal(null)}
                style={[styles.modalButton, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text }}>Cancelar</Text>
              </Pressable>
              <Pressable
                disabled={
                  mutation.isPending ||
                  !/[1-9]/.test(parseMoneyInput(amount)) ||
                  (modal === "budget" && !categoryId) ||
                  (modal === "goal" && name.trim().length < 2)
                }
                onPress={() => mutation.mutate()}
                style={[
                  styles.modalButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={{ color: "#FFF", fontWeight: "800" }}>Salvar</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
    gap: spacing.sm,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.7,
    marginTop: spacing.md,
  },
  subtitle: { fontSize: 14, marginTop: -4, marginBottom: spacing.lg },
  section: { fontSize: 17, fontWeight: "800", marginTop: spacing.md },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitle: { fontWeight: "800" },
  budgetActions: { alignItems: "flex-end", gap: spacing.sm },
  track: {
    height: 9,
    borderRadius: radius.pill,
    overflow: "hidden",
    marginTop: spacing.lg,
  },
  progress: { height: "100%", borderRadius: radius.pill },
  goalIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  modal: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    gap: spacing.md,
  },
  modalTitle: { fontSize: 19, fontWeight: "800" },
  input: {
    height: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  categoryOptions: { gap: spacing.xs },
  categoryChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  modalActions: { flexDirection: "row", gap: spacing.sm },
  modalButton: {
    flex: 1,
    height: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
