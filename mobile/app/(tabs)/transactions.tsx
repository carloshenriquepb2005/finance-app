import { Ionicons } from "@expo/vector-icons";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { router, useScrollToTop } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ACCOUNT_KINDS,
  CreateResourceSheet,
  type ResourceEdit,
} from "../../src/components/create-resource-sheet";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { SurfaceCard } from "../../src/components/surface-card";
import { Button, Chips, type Option } from "../../src/components/ui";
import { demoDashboard } from "../../src/constants/demo";
import { common } from "../../src/i18n/common";
import { copy } from "../../src/i18n/family";
import { statement as st } from "../../src/i18n/statement";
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
import { layout, radius, spacing, touch, typography } from "../../src/theme/tokens";
import type { Transaction } from "../../src/types/api";
import { formatCurrency, isNegativeMoney } from "../../src/utils/currency";
import { lastDayOf, localMonth, monthLabel, shiftMonth } from "../../src/utils/date";
import {
  categoryLabel,
  entryIcon,
  isCancelled,
  isMoneyIn,
  signedAmount,
  sourceLabel,
} from "../../src/utils/entry-display";
import { backFromTab } from "../../src/utils/navigation";
import { statementParams, useStatement, type StatementFilters } from "../../src/utils/statement";
import {
  monthSections,
  nextPage,
  type PageParam,
  type StatementPage,
} from "../../src/utils/statement-pages";
import { useTabBack } from "../../src/utils/use-back";

const t = copy.filters;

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
  const { search, scope, filters, month, set } = useStatement();
  const [showFilters, setShowFilters] = useState(false);
  const [edit, setEdit] = useState<ResourceEdit>();
  const [editOpen, setEditOpen] = useState(false);
  const family = useFamily();
  const accounts = useAccounts(scope);
  const cards = useCards(scope);
  const ownAccounts = useAccounts("mine");
  const ownCards = useCards("mine");
  const categories = useCategories();
  const list = useRef<SectionList<Transaction>>(null);
  const desktopList = useRef<ScrollView>(null);
  // useScrollToTop knows ScrollView's method; a SectionList has another one.
  const scrollToTop = useRef({
    scrollToTop: () => {
      list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true });
      desktopList.current?.scrollTo({ y: 0, animated: true });
    },
  });
  useScrollToTop(scrollToTop);
  useTabBack("transactions");

  const term = useDebounced(search.trim());
  const key = statementParams({ scope, filters }, term);
  // What was tapped on another screen is shown from its first line.
  useEffect(() => {
    list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false });
    desktopList.current?.scrollTo({ y: 0, animated: false });
  }, [key, month]);
  const query = useInfiniteQuery({
    queryKey: ["transactions", key, month],
    // Keeps the old list on screen while typing, so the search box keeps focus.
    placeholderData: keepPreviousData,
    initialPageParam: { month } as PageParam,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }): Promise<StatementPage> => {
      if (demoMode) return { month: null, items: demoDashboard.recentTransactions };
      const params = new URLSearchParams(key);
      if (pageParam.month) {
        params.set("from", `${pageParam.month}-01`);
        params.set("to", lastDayOf(pageParam.month));
      }
      if (pageParam.cursor) params.set("cursor", pageParam.cursor);
      const page = await api<Omit<StatementPage, "month">>(`/transactions?${params.toString()}`);
      return { ...page, month: pageParam.month };
    },
  });
  const pages = query.data?.pages ?? [];
  const sections = monthSections(pages);
  const last = pages.at(-1);
  const following = last ? nextPage(last) : undefined;
  // Inside a month the list just goes on; another month waits for a tap.
  const sameMonth = Boolean(following?.cursor);
  const loadRest = () => {
    if (sameMonth && !query.isFetchingNextPage && !query.isPlaceholderData)
      void query.fetchNextPage();
  };

  const setFilters = (next: StatementFilters) => set({ filters: next });
  const toggle = (field: keyof StatementFilters) => (value: string) =>
    setFilters({ ...filters, [field]: filters[field] === value ? undefined : value });
  // One month per tap; from "all months" the first tap goes to the current one.
  const shift = (delta: number) => set({ month: shiftMonth(month ?? localMonth(), delta) });
  const groups: { field: keyof StatementFilters; label: string; options: Option[] }[] = [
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
      field: "type",
      label: t.type,
      options: [
        { value: "EXPENSE", label: t.expenses },
        { value: "INCOME", label: t.incomes },
        { value: "SAVING", label: st.saved },
        { value: "TRANSFER", label: st.transfers },
      ],
    },
    {
      field: "accountId",
      label: t.account,
      options: (accounts.data ?? []).map((i) => ({ value: i.id, label: i.name })),
    },
    {
      field: "creditCardId",
      label: t.card,
      options: (cards.data ?? []).map((i) => ({ value: i.id, label: i.name })),
    },
    {
      field: "categoryId",
      label: t.category,
      options: (categories.data ?? []).map((i) => ({ value: i.id, label: i.name })),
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
  const active = groups.flatMap((group) => {
    const value = filters[group.field];
    if (!value) return [];
    const name = group.options.find((option) => option.value === value)?.label ?? group.label;
    return [{ field: group.field, name }];
  });

  const startEdit = (next: ResourceEdit) => {
    setEdit(next);
    setEditOpen(true);
  };
  const open = (item: Transaction) => {
    // The opening balance is a field of the account, so it is changed there.
    const account =
      item.type === "OPENING_BALANCE"
        ? ownAccounts.data?.find((own) => own.id === item.accountId)
        : undefined;
    if (account) startEdit({ kind: "account", account });
    else router.push({ pathname: "/transaction/[id]", params: { id: item.id } });
  };
  const amountStyle = (item: Transaction) => ({
    color: isCancelled(item)
      ? colors.textMuted
      : isMoneyIn(item)
        ? colors.success
        : colors.text,
    textDecorationLine: isCancelled(item) ? ("line-through" as const) : ("none" as const),
    fontWeight: "800" as const,
  });
  const statusLabel = (item: Transaction) =>
    isCancelled(item) ? st.cancelled : item.status === "PENDING" ? st.pending : null;

  const account = accounts.data?.find((item) => item.id === filters.accountId);
  const card = cards.data?.find((item) => item.id === filters.creditCardId);
  const ownAccount = ownAccounts.data?.find((item) => item.id === filters.accountId);
  const ownCard = ownCards.data?.find((item) => item.id === filters.creditCardId);
  const invoice = card?.invoices?.[0];
  const editable: ResourceEdit | null = ownAccount
    ? { kind: "account", account: ownAccount }
    : ownCard
      ? { kind: "card", card: ownCard }
      : null;
  const focus = account ?? card;

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={common.back}
          hitSlop={spacing.sm}
          onPress={() => backFromTab("transactions")}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text, flex: 1 }]}>
          {st.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.show}
          accessibilityState={{ expanded: showFilters }}
          onPress={() => setShowFilters((value) => !value)}
          style={[
            styles.filterIcon,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="options-outline" size={21} color={colors.text} />
        </Pressable>
      </View>
      {focus ? (
        <SurfaceCard style={styles.focus}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
              {focus.name}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
              {account ? st.currentBalance : invoice ? st.openInvoice : st.noInvoice}
            </Text>
            <Text
              style={{
                color: isNegativeMoney(account?.currentBalance) ? colors.danger : colors.text,
                fontWeight: "800",
                fontSize: typography.headline,
              }}
            >
              {formatCurrency(account ? (account.currentBalance ?? "0") : (invoice?.total ?? "0"))}
            </Text>
          </View>
          {editable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={account ? st.editAccount : st.editCard}
              onPress={() => startEdit(editable)}
              style={[styles.edit, { backgroundColor: colors.primarySoft }]}
            >
              <Ionicons name="create-outline" size={18} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>
                {common.edit}
              </Text>
            </Pressable>
          ) : null}
        </SurfaceCard>
      ) : null}
      {family.data?.family ? (
        <Chips
          options={[
            { value: "mine", label: copy.common.mine },
            { value: "family", label: copy.common.family },
          ]}
          selected={[scope]}
          onToggle={(value) => set({ scope: value as Scope, filters: {} })}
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
          onChangeText={(text) => set({ search: text })}
          placeholder={t.search}
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, color: colors.text, fontSize: typography.body }}
        />
      </View>
      <View style={styles.month}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.previousMonth}
          onPress={() => shift(-1)}
          hitSlop={spacing.sm}
        >
          <Ionicons name="chevron-back" size={22} color={colors.primary} />
        </Pressable>
        <Chips
          options={[
            { value: "month", label: monthLabel(month ?? localMonth()) },
            { value: "all", label: t.allMonths },
          ]}
          selected={[month ? "month" : "all"]}
          onToggle={(value) =>
            set({ month: value === "all" ? null : (month ?? localMonth()) })
          }
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.nextMonth}
          onPress={() => shift(1)}
          hitSlop={spacing.sm}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.primary} />
        </Pressable>
      </View>
      {active.length ? (
        <View style={styles.active}>
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {st.activeFilters}
          </Text>
          {active.map(({ field, name }) => (
            <Pressable
              key={field}
              accessibilityRole="button"
              accessibilityLabel={st.removeFilter(name)}
              onPress={() => setFilters({ ...filters, [field]: undefined })}
              style={[styles.activeChip, { backgroundColor: colors.primarySoft }]}
            >
              <Text style={{ color: colors.primary, fontWeight: "700", fontSize: typography.label }}>
                {name}
              </Text>
              <Ionicons name="close" size={16} color={colors.primary} />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilters({})}
            style={styles.clear}
          >
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>
              {common.clear}
            </Text>
          </Pressable>
        </View>
      ) : null}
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
  if (query.isError && !query.data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      </SafeAreaView>
    );

  const monthHeader = (value: string) => (
    <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}
      >
        {monthLabel(value)}
      </Text>
    </View>
  );
  const emptyMonth = (
    <Text style={{ color: colors.textMuted, fontSize: typography.body, paddingBottom: spacing.sm }}>
      {st.emptyMonth}
    </Text>
  );
  const nothing = sections.every((section) => !section.data.length);
  const footer = (
    <View style={{ paddingTop: spacing.lg, gap: spacing.sm }}>
      {query.isFetchNextPageError ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, textAlign: "center" }}>
          {query.error?.message}
        </Text>
      ) : null}
      {following ? (
        <Button
          label={
            query.isFetchingNextPage
              ? st.loadingMore
              : sameMonth || !following.month
                ? copy.common.loadMore
                : st.showMore(monthLabel(following.month))
          }
          variant="soft"
          disabled={query.isFetchingNextPage || query.isPlaceholderData}
          onPress={() => void query.fetchNextPage()}
        />
      ) : (
        <Text style={{ color: colors.textMuted, textAlign: "center", fontSize: typography.label }}>
          {nothing ? (active.length || term ? t.emptyBody : st.emptyAll) : st.theEnd}
        </Text>
      )}
    </View>
  );
  const editor = (
    <CreateResourceSheet
      visible={editOpen}
      kinds={ACCOUNT_KINDS}
      editing={edit}
      onClose={() => setEditOpen(false)}
    />
  );

  if (desktop) {
    const cell = (text: string, flex: number, strong = false) => (
      <Text
        numberOfLines={1}
        style={{
          flex,
          color: strong ? colors.text : colors.textMuted,
          fontWeight: strong ? "700" : "400",
          fontSize: typography.caption,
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
        <ScrollView ref={desktopList} contentContainerStyle={styles.desktop}>
          {header}
          {sections.map((section) => (
            <View key={section.month}>
              {monthHeader(section.month)}
              {section.data.length ? (
                <SurfaceCard style={{ padding: 0 }}>
                  <View style={[styles.row, { borderBottomColor: colors.border }]}>
                    {cell(t.columns.date, 1)}
                    {cell(t.columns.description, 3)}
                    {cell(t.columns.person, 2)}
                    {cell(t.columns.category, 2)}
                    {cell(t.columns.source, 2)}
                    {cell(t.columns.status, 1)}
                    {cell(t.columns.amount, 1.5)}
                  </View>
                  {section.data.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => open(item)}
                      style={[styles.row, { borderBottomColor: colors.border }]}
                    >
                      {cell(formatDate(item.transactionDate), 1)}
                      {cell(item.description, 3, true)}
                      {cell(item.user?.name ?? "", 2)}
                      {cell(categoryLabel(item) ?? "", 2)}
                      {cell(sourceLabel(item), 2)}
                      {cell(statusLabel(item) ?? "", 1)}
                      <Text
                        numberOfLines={1}
                        style={[{ flex: 1.5, fontSize: typography.caption }, amountStyle(item)]}
                      >
                        {signedAmount(item)}
                      </Text>
                    </Pressable>
                  ))}
                </SurfaceCard>
              ) : (
                emptyMonth
              )}
            </View>
          ))}
          {footer}
        </ScrollView>
        {editor}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <SectionList
        ref={list}
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled
        onEndReached={loadRest}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        renderSectionHeader={({ section }) => monthHeader(section.month)}
        renderSectionFooter={({ section }) => (section.data.length ? null : emptyMonth)}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => open(item)}>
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
                  name={entryIcon(item) as keyof typeof Ionicons.glyphMap}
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
                    statusLabel(item),
                    scope === "family" ? item.user?.name : null,
                    categoryLabel(item),
                    sourceLabel(item),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Text style={amountStyle(item)}>{signedAmount(item)}</Text>
            </SurfaceCard>
          </Pressable>
        )}
      />
      {editor}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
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
  focus: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  edit: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xxs,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  active: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs },
  activeChip: {
    minHeight: touch.chip,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xxs,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  clear: { minHeight: touch.chip, justifyContent: "center", paddingHorizontal: spacing.xs },
  sectionHeader: { paddingVertical: spacing.sm },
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
  itemTitle: { fontWeight: "700", fontSize: typography.label },
  itemMeta: { fontSize: typography.caption, marginTop: spacing.xxs },
});
