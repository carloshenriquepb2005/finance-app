import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { router } from "expo-router";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { SurfaceCard } from "../../src/components/surface-card";
import { demoDashboard } from "../../src/constants/demo";
import { api } from "../../src/services/api";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import type { Transaction } from "../../src/types/api";
import { formatCurrency } from "../../src/utils/currency";

const filters = ["Todos", "Despesas", "Receitas"] as const;
export default function TransactionsScreen() {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("Todos");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [status, setStatus] = useState<"ALL" | "PAID" | "PENDING">("ALL");
  const query = useQuery({
    queryKey: ["transactions"],
    queryFn: () =>
      demoMode
        ? Promise.resolve({ items: demoDashboard.recentTransactions })
        : api<{ items: Transaction[] }>("/transactions"),
  });
  if (query.isLoading) return <LoadingState />;
  if (query.isError)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      </SafeAreaView>
    );
  const items = (query.data?.items ?? []).filter(
    (item) =>
      item.description.toLowerCase().includes(search.toLowerCase()) &&
      (status === "ALL" || item.status === status) &&
      (filter === "Todos" ||
        (filter === "Despesas"
          ? item.type === "EXPENSE"
          : item.type === "INCOME")),
  );
  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>
          Movimentações
        </Text>
        <Pressable
          accessibilityLabel="Filtros avançados"
          onPress={() => setShowAdvanced((value) => !value)}
          style={[
            styles.filterIcon,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="options-outline" size={21} color={colors.text} />
        </Pressable>
      </View>
      <View
        style={[
          styles.search,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="search-outline" size={20} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="Pesquisar movimentações"
          value={search}
          onChangeText={setSearch}
          placeholder="Uber, mercado, salário…"
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, color: colors.text, fontSize: 15 }}
        />
      </View>
      <View style={styles.filters}>
        {filters.map((value) => (
          <Pressable
            key={value}
            onPress={() => setFilter(value)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  filter === value ? colors.primary : colors.surface,
                borderColor: filter === value ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={{
                color: filter === value ? "#FFF" : colors.textMuted,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {value}
            </Text>
          </Pressable>
        ))}
      </View>
      {showAdvanced ? (
        <View style={styles.advancedFilters}>
          {(["ALL", "PAID", "PENDING"] as const).map((value) => (
            <Pressable
              key={value}
              onPress={() => setStatus(value)}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    status === value ? colors.primarySoft : colors.surface,
                  borderColor:
                    status === value ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: status === value ? colors.primary : colors.textMuted,
                  fontWeight: "700",
                  fontSize: 12,
                }}
              >
                {value === "ALL"
                  ? "Todos os status"
                  : value === "PAID"
                    ? "Pagos"
                    : "Pendentes"}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons
              name="receipt-outline"
              size={40}
              color={colors.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Nenhuma movimentação
            </Text>
            <Text style={{ color: colors.textMuted, textAlign: "center" }}>
              Ajuste os filtros ou adicione sua primeira movimentação.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/transaction/[id]",
                params: { id: item.id },
              })
            }
          >
            <SurfaceCard style={styles.item}>
              <View
                style={[
                  styles.itemIcon,
                  {
                    backgroundColor: `${item.category?.color ?? colors.primary}18`,
                  },
                ]}
              >
                <Ionicons
                  name={
                    (item.category?.icon as keyof typeof Ionicons.glyphMap) ??
                    "receipt-outline"
                  }
                  size={21}
                  color={item.category?.color ?? colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {item.description}
                </Text>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  {item.category?.name} ·{" "}
                  {new Date(
                    `${item.transactionDate}T12:00:00`,
                  ).toLocaleDateString("pt-BR")}
                </Text>
              </View>
              <Text
                style={{
                  color: item.type === "INCOME" ? colors.success : colors.text,
                  fontWeight: "800",
                }}
              >
                {item.type === "INCOME" ? "+" : "-"}{" "}
                {formatCurrency(item.amount)}
              </Text>
            </SurfaceCard>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 26, fontWeight: "800", letterSpacing: -0.7 },
  filterIcon: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    height: 50,
    borderRadius: radius.lg,
    borderWidth: 1,
    margin: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  filters: {
    flexDirection: "row",
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  advancedFilters: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  list: { padding: spacing.lg, paddingTop: 0, flexGrow: 1 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  itemIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontWeight: "700", fontSize: 14 },
  empty: {
    flex: 1,
    minHeight: 360,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
});
