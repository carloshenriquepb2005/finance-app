import { Ionicons } from "@expo/vector-icons";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { common } from "../../src/i18n/common";
import { SurfaceCard } from "../../src/components/surface-card";
import { Button, Chips, type Option } from "../../src/components/ui";
import { demoDashboard } from "../../src/constants/demo";
import { copy } from "../../src/i18n/family";
import { api } from "../../src/services/api";
import {
  formatDate,
  useAccounts,
  useCards,
  useCategories,
  useFamily,
  type Scope,
} from "../../src/services/family";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing } from "../../src/theme/tokens";
import type { Transaction } from "../../src/types/api";
import { formatCurrency } from "../../src/utils/currency";
import { lastDayOf, localMonth, monthLabel, shiftMonth } from "../../src/utils/date";

const t = copy.filters;
type Page = { items: Transaction[]; nextCursor?: string | null };
type Filters = Partial<
  Record<
    "ownerId" | "creditCardId" | "accountId" | "categoryId" | "type" | "status",
    string
  >
>;

function useDebounced(value: string) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), 350);
    return () => clearTimeout(timer);
  }, [value]);
  return debounced;
}

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const desktop = width >= layout.desktopBreakpoint;
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<Scope>("mine");
  const [filters, setFilters] = useState<Filters>({});
  // "YYYY-MM", or null for "all months".
  const [month, setMonth] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const family = useFamily();
  const accounts = useAccounts(scope);
  const cards = useCards(scope);
  const categories = useCategories();

  const params = new URLSearchParams({ scope });
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  const term = useDebounced(search.trim());
  if (term) params.set("search", term);
  if (month) {
    params.set("from", `${month}-01`);
    params.set("to", lastDayOf(month));
  }
  const key = params.toString();
  const query = useInfiniteQuery({
    queryKey: ["transactions", key],
    // Keeps the old list on screen while typing, so the search box keeps focus.
    placeholderData: keepPreviousData,
    initialPageParam: null as string | null,
    getNextPageParam: (page: Page) => page.nextCursor ?? undefined,
    queryFn: ({ pageParam }): Promise<Page> =>
      demoMode
        ? Promise.resolve({ items: demoDashboard.recentTransactions })
        : api<Page>(
            `/transactions?${key}${pageParam ? `&cursor=${pageParam}` : ""}`,
          ),
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const toggle = (field: keyof Filters) => (value: string) =>
    setFilters((current) => ({
      ...current,
      [field]: current[field] === value ? undefined : value,
    }));
  // One month per tap; from "all months" the first tap goes to the current one.
  const shift = (delta: number) =>
    setMonth((current) =>
      current ? shiftMonth(current, delta) : shiftMonth(localMonth(), delta),
    );
  const groups: { field: keyof Filters; label: string; options: Option[] }[] = [
    ...(scope === "family" && family.data?.family
      ? [
          {
            field: "ownerId" as const,
            label: t.person,
            options: family.data.family.members.map((member) => ({
              value: member.userId,
              label: member.name,
            })),
          },
        ]
      : []),
    {
      field: "creditCardId",
      label: t.card,
      options: (cards.data ?? []).map((i) => ({ value: i.id, label: i.name })),
    },
    {
      field: "accountId",
      label: t.account,
      options: (accounts.data ?? []).map((i) => ({
        value: i.id,
        label: i.name,
      })),
    },
    {
      field: "categoryId",
      label: t.category,
      options: (categories.data ?? []).map((i) => ({
        value: i.id,
        label: i.name,
      })),
    },
    {
      field: "type",
      label: t.type,
      options: [
        { value: "EXPENSE", label: t.expenses },
        { value: "INCOME", label: t.incomes },
      ],
    },
    {
      field: "status",
      label: t.status,
      options: [
        { value: "PAID", label: t.paid },
        { value: "PENDING", label: t.pending },
      ],
    },
  ];

  const open = (id: string) =>
    router.push({ pathname: "/transaction/[id]", params: { id } });
  const amountOf = (item: Transaction) =>
    `${item.type === "INCOME" ? "+" : "-"} ${formatCurrency(item.amount)}`;
  const sourceOf = (item: Transaction) =>
    item.creditCard?.name ?? item.account?.name ?? "";

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t.title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.show}
          onPress={() => setShowFilters((value) => !value)}
          style={[
            styles.filterIcon,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="options-outline" size={21} color={colors.text} />
        </Pressable>
      </View>
      {family.data?.family ? (
        <Chips
          options={[
            { value: "mine", label: copy.common.mine },
            { value: "family", label: copy.common.family },
          ]}
          selected={[scope]}
          onToggle={(value) => {
            setScope(value as Scope);
            setFilters({});
          }}
        />
      ) : null}
      <View
        style={[
          styles.search,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="search-outline" size={20} color={colors.textMuted} />
        <TextInput
          accessibilityLabel={t.search}
          value={search}
          onChangeText={setSearch}
          placeholder={t.search}
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, color: colors.text, fontSize: 15 }}
        />
      </View>
      <View style={styles.month}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.previousMonth}
          onPress={() => shift(-1)}
          hitSlop={spacing.sm}
        >
          <Ionicons name="chevron-back" size={20} color={colors.primary} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setMonth(null)}>
          <Text style={[styles.monthLabel, { color: colors.text }]}>
            {month ? monthLabel(month) : t.allMonths}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.nextMonth}
          onPress={() => shift(1)}
          hitSlop={spacing.sm}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
      </View>
      {showFilters || desktop
        ? groups
            .filter((group) => group.options.length)
            .map((group) => (
              <Chips
                key={group.field}
                label={group.label}
                options={group.options}
                selected={[filters[group.field]]}
                onToggle={toggle(group.field)}
              />
            ))
        : null}
    </View>
  );

  if (query.isLoading) return <LoadingState label={common.loadingMessages.transactions} />;
  if (query.isError)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      </SafeAreaView>
    );

  const empty = (
    <View style={styles.empty}>
      <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {t.emptyTitle}
      </Text>
      <Text style={{ color: colors.textMuted, textAlign: "center" }}>
        {t.emptyBody}
      </Text>
    </View>
  );
  const more = query.hasNextPage ? (
    <View style={{ paddingTop: spacing.md }}>
      <Button
        label={copy.common.loadMore}
        variant="soft"
        disabled={query.isFetchingNextPage}
        onPress={() => void query.fetchNextPage()}
      />
    </View>
  ) : null;

  if (desktop) {
    const cell = (text: string, flex: number, strong = false) => (
      <Text
        numberOfLines={1}
        style={{
          flex,
          color: strong ? colors.text : colors.textMuted,
          fontWeight: strong ? "700" : "400",
          fontSize: 13,
        }}
      >
        {text}
      </Text>
    );
    return (
      <SafeAreaView
        edges={["top"]}
        style={{ flex: 1, backgroundColor: colors.background }}
      >
        <ScrollView contentContainerStyle={styles.desktop}>
          {header}
          {items.length ? (
            <SurfaceCard style={{ padding: 0 }}>
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                {cell(t.columns.date, 1)}
                {cell(t.columns.description, 3)}
                {cell(t.columns.person, 2)}
                {cell(t.columns.category, 2)}
                {cell(t.columns.source, 2)}
                {cell(t.columns.amount, 1.5)}
              </View>
              {items.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => open(item.id)}
                  style={[styles.row, { borderBottomColor: colors.border }]}
                >
                  {cell(formatDate(item.transactionDate), 1)}
                  {cell(item.description, 3, true)}
                  {cell(item.user?.name ?? "", 2)}
                  {cell(item.category?.name ?? "", 2)}
                  {cell(sourceOf(item), 2)}
                  {cell(amountOf(item), 1.5, true)}
                </Pressable>
              ))}
            </SurfaceCard>
          ) : (
            empty
          )}
          {more}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={header}
        ListFooterComponent={more}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item.id)}>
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
                <Text style={[styles.itemMeta, { color: colors.textMuted }]}>
                  {[
                    formatDate(item.transactionDate),
                    scope === "family" ? item.user?.name : null,
                    item.category?.name,
                    sourceOf(item),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Text
                style={{
                  color: item.type === "INCOME" ? colors.success : colors.text,
                  fontWeight: "800",
                }}
              >
                {amountOf(item)}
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
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  month: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthLabel: { fontWeight: "700", textTransform: "capitalize" },
  list: { padding: spacing.lg, paddingTop: 0, flexGrow: 1 },
  desktop: {
    padding: spacing.lg,
    paddingTop: 0,
    width: "100%",
    maxWidth: layout.contentMaxWidth,
    alignSelf: "center",
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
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
  itemMeta: { fontSize: 12, marginTop: spacing.xxs },
  empty: {
    flex: 1,
    minHeight: 280,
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
