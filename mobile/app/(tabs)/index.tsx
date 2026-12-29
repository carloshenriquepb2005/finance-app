import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useScrollToTop } from "expo-router";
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
import { BalanceCarousel } from "../../src/components/balance-carousel";
import { ALL_KINDS, CreateResourceSheet } from "../../src/components/create-resource-sheet";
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
import { useAccounts, useCards, useFamily, type Scope } from "../../src/services/family";
import { useSheet } from "../../src/services/finance";
import { home } from "../../src/i18n/home";
import { localMonth } from "../../src/utils/date";

import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing, typography } from "../../src/theme/tokens";
import type {
  DashboardSummary,
  Profile,
  Transaction,
} from "../../src/types/api";
import { formatCurrency, isNegativeMoney, isZeroMoney, subtractMoney } from "../../src/utils/currency";
import {
  categoryLabel,
  entryIcon,
  isCancelled,
  isMoneyIn,
  signedAmount,
  sourceLabel,
} from "../../src/utils/entry-display";
import { statement } from "../../src/i18n/statement";
import { openInnerTab } from "../../src/utils/navigation";
import { openStatement, type StatementFilters } from "../../src/utils/statement";
import { useExitOnDoubleBack } from "../../src/utils/use-back";

function TransactionRow({
  item,
  hidden,
}: {
  item: Transaction;
  hidden: boolean;
}) {
  const { colors } = useTheme();
  const cancelled = isCancelled(item);
  return (
    <Pressable
      accessibilityRole="button"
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
          name={entryIcon(item) as keyof typeof Ionicons.glyphMap}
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
          {[cancelled ? statement.cancelled : null, categoryLabel(item), sourceLabel(item)]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <Text
        style={{
          color: cancelled ? colors.textMuted : isMoneyIn(item) ? colors.success : colors.text,
          textDecorationLine: cancelled ? "line-through" : "none",
          fontWeight: "800",
        }}
      >
        {signedAmount(item, hidden)}
      </Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(false);
  const [period, setPeriod] = useState<3 | 6 | 12>(6);
  const [scope, setScope] = useState<Scope>("mine");
  const [creating, setCreating] = useState(false);
  const family = useFamily();
  const accounts = useAccounts(scope);
  const cards = useCards(scope);
  const scroll = useRef<ScrollView>(null);
  useScrollToTop(scroll);
  useExitOnDoubleBack();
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
    !sheetData?.savings.length &&
    !sheetData?.transfers.length;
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
        savedExternal: "0",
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
  const emptyFlow = data.cashFlow
    .slice(-period)
    .every((item) => isZeroMoney(item.income) && isZeroMoney(item.expenses));
  const show = (filters: StatementFilters) => openStatement("index", { scope, filters });
  const refresh = () =>
    Promise.all([dashboard.refetch(), sheet.refetch(), accounts.refetch(), cards.refetch()]);
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scroll}
        refreshControl={
          <RefreshControl
            refreshing={dashboard.isRefetching}
            onRefresh={() => void refresh()}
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
        <View style={styles.total}>
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {ptBR.totalBalance}
          </Text>
          <Text
            style={{
              color: isNegativeMoney(data.totalBalance) && !hidden ? colors.danger : colors.text,
              fontWeight: "800",
              fontSize: typography.body,
            }}
          >
            {formatCurrency(data.totalBalance, hidden)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? home.showValues : home.hideValues}
            hitSlop={spacing.sm}
            onPress={toggleHidden}
          >
            <Ionicons
              name={hidden ? "eye-off-outline" : "eye-outline"}
              color={colors.primary}
              size={21}
            />
          </Pressable>
        </View>
        <BalanceCarousel
          // A different list of cards starts again from the first one.
          key={scope}
          accounts={accounts.data ?? []}
          cards={cards.data ?? []}
          hidden={hidden}
          onAccount={(account) => show({ accountId: account.id })}
          onCard={(card) => show({ creditCardId: card.id })}
          onNew={() => setCreating(true)}
        />
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{home.thisMonth}</Text>
          <View style={styles.monthGrid}>
            {(
              [
                [home.income, monthTotals.income, colors.success, "arrow-down", "INCOME"],
                [home.expense, monthTotals.expense, colors.danger, "arrow-up", "EXPENSE"],
                [home.saved, monthTotals.saved, colors.primary, "cash-outline", "SAVING"],
                [
                  home.remaining,
                  monthTotals.remaining,
                  isNegativeMoney(monthTotals.remaining) ? colors.danger : colors.text,
                  "wallet-outline",
                  undefined,
                ],
              ] as const
            ).map(([label, value, color, icon, type]) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${formatCurrency(value, hidden)}`}
                accessibilityHint={home.seeEntries(label)}
                onPress={() => show(type ? { type } : {})}
                style={({ pressed }) => [
                  styles.monthCell,
                  { borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.monthCellTop}>
                  <Ionicons name={icon} size={16} color={color} />
                  <Text style={[styles.summaryLabel, { color: colors.textMuted, flex: 1 }]}>{label}</Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                </View>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.summaryValue, { color }]}>
                  {formatCurrency(value, hidden)}
                </Text>
              </Pressable>
            ))}
          </View>
          {isZeroMoney(monthTotals.savedExternal) ? null : (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              {sheetCopy.externalNote(formatCurrency(monthTotals.savedExternal, hidden))}
            </Text>
          )}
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
          {emptyFlow ? (
            <Text style={[styles.emptyNote, { color: colors.textMuted }]}>{home.emptyChart}</Text>
          ) : (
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
          )}
        </SurfaceCard>
        {data.budgetAlerts[0] ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => openInnerTab("planning", "index")}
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
            {data.categoryBreakdown.length ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={spacing.sm}
                onPress={() => show({ type: "EXPENSE" })}
              >
                <Text style={{ color: colors.primary, fontWeight: "700" }}>
                  {home.details}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {data.categoryBreakdown.length ? (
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
          ) : (
            <Text style={[styles.emptyNote, { color: colors.textMuted }]}>{home.emptyCategories}</Text>
          )}
          {data.categoryBreakdown.slice(0, 4).map((category) => (
            <Pressable
              key={category.categoryId}
              accessibilityRole="button"
              accessibilityHint={home.seeEntries(category.name)}
              onPress={() => show({ type: "EXPENSE", categoryId: category.categoryId })}
              style={styles.categoryRow}
            >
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
            </Pressable>
          ))}
        </SurfaceCard>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {ptBR.recent}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={spacing.sm} onPress={() => show({})}>
            <Text style={{ color: colors.primary, fontWeight: "700" }}>
              {ptBR.seeAll}
            </Text>
          </Pressable>
        </View>
        <SurfaceCard style={{ paddingVertical: spacing.xs }}>
          {data.recentTransactions.length ? null : (
            <Text style={[styles.emptyNote, { color: colors.textMuted }]}>{home.emptyRecent}</Text>
          )}
          {data.recentTransactions.map((item) => (
            <TransactionRow key={item.id} item={item} hidden={hidden} />
          ))}
        </SurfaceCard>
      </ScrollView>
      <CreateResourceSheet
        visible={creating}
        kinds={ALL_KINDS}
        onClose={() => setCreating(false)}
      />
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
  monthGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  monthCell: {
    minWidth: 120,
    flexGrow: 1,
    flexBasis: "45%",
    gap: spacing.xxs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  monthCellTop: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  note: { fontSize: typography.caption, marginTop: spacing.sm },
  emptyNote: { fontSize: typography.label, lineHeight: 21, paddingVertical: spacing.md },
  total: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  shortcuts: { flexDirection: "row", gap: spacing.sm },
  shortcut: { flex: 1, minHeight: 76, borderWidth: 1, borderRadius: radius.lg, padding: spacing.sm, alignItems: "center", justifyContent: "center", gap: 4 },
  summaryLabel: { fontSize: typography.caption },
  summaryValue: { fontSize: typography.body, fontWeight: "800" },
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
