import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { common } from "../../src/i18n/common";
import { SurfaceCard } from "../../src/components/surface-card";
import { demoDashboard, demoProfile } from "../../src/constants/demo";
import { ptBR } from "../../src/i18n/pt-BR";
import { api } from "../../src/services/api";
import { Chips } from "../../src/components/ui";
import { useToast } from "../../src/components/toast";
import { sheet as sheetCopy } from "../../src/i18n/sheet";
import { copy } from "../../src/i18n/family";
import { useFamily, type Scope } from "../../src/services/family";
import { useSheet } from "../../src/services/finance";
import { home } from "../../src/i18n/home";
import { localMonth } from "../../src/utils/date";

import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing } from "../../src/theme/tokens";
import type {
  DashboardSummary,
  Profile,
  Transaction,
} from "../../src/types/api";
import { formatCurrency, subtractMoney } from "../../src/utils/currency";

function TransactionRow({
  item,
  hidden,
}: {
  item: Transaction;
  hidden: boolean;
}) {
  const { colors } = useTheme();
  const income = item.type === "INCOME";
  return (
    <Pressable
      style={styles.row}
      onPress={() =>
        router.push({ pathname: "/transaction/[id]", params: { id: item.id } })
      }
    >
      <View
        style={[
          styles.categoryIcon,
          { backgroundColor: `${item.category?.color ?? colors.primary}1A` },
        ]}
      >
        <Ionicons
          name={
            (item.category?.icon as keyof typeof Ionicons.glyphMap) ??
            "receipt-outline"
          }
          size={20}
          color={item.category?.color ?? colors.primary}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={[styles.rowTitle, { color: colors.text }]}
        >
          {item.description}
        </Text>
        <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
          {item.category?.name ?? (item.creditCard ? home.card(item.creditCard.name) : home.transfer)} · {item.account?.name ?? item.creditCard?.name}
        </Text>
      </View>
      <Text
        style={{
          color: income ? colors.success : colors.text,
          fontWeight: "800",
        }}
      >
        {income ? "+ " : "- "}
        {formatCurrency(item.amount, hidden)}
      </Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(false);
  const [period, setPeriod] = useState<3 | 6 | 12>(6);
  const [scope, setScope] = useState<Scope>("mine");
  const family = useFamily();
  useEffect(() => {
    void AsyncStorage.getItem("finora.hideValues").then((value) =>
      setHidden(value === "true"),
    );
  }, []);
  const dashboard = useQuery({
    queryKey: ["dashboard", scope],
    placeholderData: keepPreviousData,
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoDashboard)
        : api<DashboardSummary>(`/dashboard/summary?scope=${scope}`),
  });
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      demoMode ? Promise.resolve(demoProfile) : api<Profile>("/profile"),
  });
  const sheet = useSheet(localMonth(), scope);
  const toast = useToast();
  const sheetData = sheet.data;
  const familyEmpty =
    scope === "family" &&
    Boolean(sheetData) &&
    !sheetData?.incomes.length &&
    !sheetData?.accountRows.length &&
    !sheetData?.cardRows.length &&
    !sheetData?.savings.length;
  const warned = useRef(false);
  useEffect(() => {
    if (scope !== "family") warned.current = false;
    else if (familyEmpty && !warned.current) {
      warned.current = true;
      toast(sheetCopy.familyEmpty);
    }
  }, [familyEmpty, scope, toast]);
  const toggleHidden = () => {
    const next = !hidden;
    setHidden(next);
    void AsyncStorage.setItem("finora.hideValues", String(next));
  };
  if (dashboard.isLoading) return <LoadingState label={common.loadingMessages.home} />;
  if (dashboard.isError || !dashboard.data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={
            dashboard.error?.message ?? "Tente novamente em alguns segundos."
          }
          retry={() => void dashboard.refetch()}
        />
      </SafeAreaView>
    );
  const data = dashboard.data;
  const sheetTotals = sheet.data?.totals;
  const monthTotals = sheetTotals
    ? sheetTotals
    : {
        income: data.monthIncome,
        expense: data.monthExpenses,
        saved: "0",
        remaining: subtractMoney(data.monthIncome, data.monthExpenses),
      };
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const maxFlow = Math.max(
    ...data.cashFlow
      .slice(-period)
      .flatMap((item) => [Number(item.income), Number(item.expenses)]),
    1,
  );
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={dashboard.isRefetching}
            onRefresh={() => void dashboard.refetch()}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>
              {greeting},
            </Text>
            <Text style={[styles.greeting, { color: colors.text }]}>
              {profile.data?.name.split(" ")[0] ?? "Olá"} 👋
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notificações"
            onPress={() => router.push("/notifications")}
            style={[
              styles.iconButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name="notifications-outline"
              size={22}
              color={colors.text}
            />
          </Pressable>
        </View>
        {family.data?.family ? (
          <Chips
            options={[
              { value: "mine", label: copy.common.mine },
              { value: "family", label: copy.common.family },
            ]}
            selected={[scope]}
            onToggle={(value) => setScope(value as Scope)}
          />
        ) : null}
        <View style={[styles.hero, { backgroundColor: colors.primary }]}>
          <View style={styles.heroGlow} />
          <View style={styles.balanceLabel}>
            <Text style={styles.heroLabel}>{ptBR.totalBalance}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                hidden ? home.showValues : home.hideValues
              }
              hitSlop={12}
              onPress={toggleHidden}
            >
              <Ionicons
                name={hidden ? "eye-off-outline" : "eye-outline"}
                color="#FFFFFF"
                size={21}
              />
            </Pressable>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.balance}>
            {formatCurrency(data.totalBalance, hidden)}
          </Text>
          <View style={styles.heroFooter}>
            <Text style={styles.heroFootLabel}>{home.availableBalance}</Text>
          </View>
        </View>
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{home.thisMonth}</Text>
          <View style={styles.monthGrid}>
            {(
              [
                [home.income, monthTotals.income, colors.success, "arrow-down"],
                [home.expense, monthTotals.expense, colors.danger, "arrow-up"],
                [home.saved, monthTotals.saved, colors.primary, "cash-outline"],
                [home.remaining, monthTotals.remaining, colors.text, "wallet-outline"],
              ] as const
            ).map(([label, value, color, icon]) => (
              <View key={label} style={styles.monthCell}>
                <Ionicons name={icon} size={16} color={color} />
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>{label}</Text>
                <Text style={[styles.summaryValue, { color }]}>{formatCurrency(value, hidden)}</Text>
              </View>
            ))}
          </View>
        </SurfaceCard>
        <View style={styles.shortcuts}>
          {(
            [
              [home.shortcuts.month, "/month", "calendar-outline"],
              [home.shortcuts.import, "/import", "document-text-outline"],
              [home.shortcuts.sheet, "/(tabs)/sheet", "grid-outline"],
            ] as const
          ).map(([label, href, icon]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => router.push(href)}
              style={[styles.shortcut, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name={icon} size={22} color={colors.primary} />
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14, textAlign: "center" }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <SurfaceCard>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                {home.cashFlow}
              </Text>
              <Text style={[styles.sectionSub, { color: colors.textMuted }]}>
                {home.cashFlowSub(period)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={home.periodLabel(period === 3 ? 6 : period === 6 ? 12 : 3)}
              hitSlop={8}
              onPress={() =>
                setPeriod(period === 3 ? 6 : period === 6 ? 12 : 3)
              }
              style={[styles.period, { backgroundColor: colors.primarySoft }]}
            >
              <Text
                style={{
                  color: colors.primary,
                  fontSize: 12,
                  fontWeight: "800",
                }}
              >
                {period} meses
              </Text>
            </Pressable>
          </View>
          <View style={styles.chart}>
            {data.cashFlow.slice(-period).map((item) => (
              <View key={item.month} style={styles.barGroup}>
                <View style={styles.bars}>
                  <View
                    style={{
                      width: 7,
                      height: (74 * Number(item.income)) / maxFlow,
                      borderRadius: 4,
                      backgroundColor: colors.primary,
                    }}
                  />
                  <View
                    style={{
                      width: 7,
                      height: (74 * Number(item.expenses)) / maxFlow,
                      borderRadius: 4,
                      backgroundColor: colors.primarySoft,
                    }}
                  />
                </View>
                <Text style={[styles.month, { color: colors.textMuted }]}>
                  {new Date(`${item.month}-02`)
                    .toLocaleDateString("pt-BR", { month: "short" })
                    .replace(".", "")}
                </Text>
              </View>
            ))}
          </View>
        </SurfaceCard>
        {data.budgetAlerts[0] ? (
          <Pressable
            onPress={() => router.push("/(tabs)/planning")}
            style={[
              styles.insight,
              {
                backgroundColor: colors.warning + "18",
                borderColor: colors.warning + "45",
              },
            ]}
          >
            <View
              style={[styles.insightIcon, { backgroundColor: colors.warning }]}
            >
              <Ionicons name="sparkles" color="#FFF" size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.insightTitle, { color: colors.text }]}>
                {home.budgetAlertTitle}
              </Text>
              <Text style={[styles.insightBody, { color: colors.textMuted }]}>
                Você já usou {data.budgetAlerts[0].percentage}% em{" "}
                {data.budgetAlerts[0].category}.
              </Text>
            </View>
            <Ionicons name="chevron-forward" color={colors.textMuted} />
          </Pressable>
        ) : null}
        <SurfaceCard>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {ptBR.categories}
            </Text>
            <Pressable onPress={() => router.push("/(tabs)/transactions")}>
              <Text style={{ color: colors.primary, fontWeight: "700" }}>
                {home.details}
              </Text>
            </Pressable>
          </View>
          <View
            style={[styles.categoryBar, { backgroundColor: colors.border }]}
          >
            {data.categoryBreakdown.map((category) => (
              <View
                key={category.categoryId}
                style={{
                  backgroundColor: category.color,
                  width: `${category.percentage}%`,
                }}
              />
            ))}
          </View>
          {data.categoryBreakdown.slice(0, 4).map((category) => (
            <View key={category.categoryId} style={styles.categoryRow}>
              <View style={[styles.dot, { backgroundColor: category.color }]} />
              <Text style={[styles.categoryName, { color: colors.text }]}>
                {category.name}
              </Text>
              <Text
                style={[styles.categoryAmount, { color: colors.textMuted }]}
              >
                {formatCurrency(category.amount, hidden)}
              </Text>
              <Text style={[styles.categoryPercent, { color: colors.text }]}>
                {category.percentage}%
              </Text>
            </View>
          ))}
        </SurfaceCard>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {ptBR.recent}
          </Text>
          <Pressable onPress={() => router.push("/(tabs)/transactions")}>
            <Text style={{ color: colors.primary, fontWeight: "700" }}>
              {ptBR.seeAll}
            </Text>
          </Pressable>
        </View>
        <SurfaceCard style={{ paddingVertical: spacing.xs }}>
          {data.recentTransactions.map((item) => (
            <TransactionRow key={item.id} item={item} hidden={hidden} />
          ))}
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: layout.contentMaxWidth,
    alignSelf: "center",
    padding: spacing.lg,
    paddingBottom: spacing.huge,
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  eyebrow: { fontSize: 13 },
  greeting: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    width: 7,
    height: 7,
    borderRadius: 4,
    position: "absolute",
    top: 10,
    right: 10,
    borderWidth: 1.5,
    borderColor: "#FFF",
  },
  hero: {
    borderRadius: 24,
    padding: spacing.xl,
    minHeight: 178,
    overflow: "hidden",
    shadowColor: "#5B5CE2",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  heroGlow: {
    position: "absolute",
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: "rgba(255,255,255,0.09)",
    right: -70,
    top: -80,
  },
  balanceLabel: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  heroLabel: { color: "rgba(255,255,255,0.8)", fontWeight: "600" },
  balance: {
    color: "#FFF",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1.2,
    marginTop: spacing.sm,
  },
  heroFooter: {
    marginTop: "auto",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heroFootLabel: { color: "rgba(255,255,255,0.7)", fontSize: 12 },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.sm },
  monthCell: { minWidth: 120, flexGrow: 1, flexBasis: "45%", gap: 2 },
  shortcuts: { flexDirection: "row", gap: spacing.sm },
  shortcut: { flex: 1, minHeight: 76, borderWidth: 1, borderRadius: radius.lg, padding: spacing.sm, alignItems: "center", justifyContent: "center", gap: 4 },
  summaryRow: { flexDirection: "row", gap: spacing.sm },
  summaryCard: { flex: 1, padding: spacing.md },
  smallIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryLabel: { fontSize: 12, marginTop: spacing.sm },
  summaryValue: { fontSize: 16, fontWeight: "800", marginTop: 3 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  sectionSub: { fontSize: 11, marginTop: 3 },
  period: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chart: {
    height: 104,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-end",
    marginTop: spacing.lg,
  },
  barGroup: { alignItems: "center", flex: 1 },
  bars: { height: 78, flexDirection: "row", gap: 3, alignItems: "flex-end" },
  month: { fontSize: 10, textTransform: "capitalize", marginTop: 6 },
  insight: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  insightIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  insightTitle: { fontWeight: "800", fontSize: 14 },
  insightBody: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  categoryBar: {
    flexDirection: "row",
    overflow: "hidden",
    height: 10,
    borderRadius: 5,
    marginVertical: spacing.lg,
  },
  categoryRow: { flexDirection: "row", alignItems: "center", minHeight: 32 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.sm },
  categoryName: { flex: 1, fontSize: 13 },
  categoryAmount: { fontSize: 12, marginRight: spacing.md },
  categoryPercent: {
    width: 34,
    textAlign: "right",
    fontWeight: "800",
    fontSize: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 68,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 14, fontWeight: "700" },
  rowMeta: { fontSize: 11, marginTop: 3 },
});
