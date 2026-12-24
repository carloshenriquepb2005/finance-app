import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExportSheet } from "../../src/components/export-sheet";
import { Segmented } from "../../src/components/segmented";
import {
  draftFromRow,
  EditSheet,
  RowCard,
  RowTable,
  SectionHeader,
  Totals,
  type Draft,
  type RowState,
} from "../../src/components/sheet-parts";
import { useToast } from "../../src/components/toast";
import { Button, confirmAction } from "../../src/components/ui";
import { common } from "../../src/i18n/common";
import { copy as familyCopy } from "../../src/i18n/family";
import { entry } from "../../src/i18n/entry";
import { exportCopy } from "../../src/i18n/export";
import { sheet as t } from "../../src/i18n/sheet";
import { api } from "../../src/services/api";
import {
  useCategories,
  useFamily,
  type Scope,
} from "../../src/services/family";
import {
  invalidateFinance,
  isSavingsAccount,
  useSheet,
  type Sheet,
  type SheetRow,
} from "../../src/services/finance";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../../src/theme/tokens";
import { formatCurrency, parseMoneyInput, sumMoney } from "../../src/utils/currency";
import { defaultDateIn, formatDate, localMonth, monthLabel, shiftMonth } from "../../src/utils/date";
import { sheetHome } from "../../src/utils/sheet-home";

type Section = {
  key: string;
  title: string;
  subtitle?: string;
  rows: SheetRow[];
  total: string;
  /** Blank line to type a new entry in; null when the person cannot add here. */
  blank: Draft | null;
  addTo?: "saving";
  icon: keyof typeof Ionicons.glyphMap;
  tone: "success" | "danger" | "primary";
};

/** overview = summary cards; "all" = the whole sheet; otherwise one section key. */
type View_ = "overview" | "all" | string;

const isValid = (draft: Draft) =>
  Number(draft.amount) > 0 && draft.description.trim().length >= 2;

/** One request per kind of line; the server keeps balances and invoices right. */
async function persist(draft: Draft) {
  if (draft.kind === "SAVING") {
    // Savings are transfers: both halves and both balances change together.
    if (!draft.transferGroupId) throw new Error(common.genericError);
    return api(`/transfers/${draft.transferGroupId}`, {
      method: "PATCH",
      body: JSON.stringify({
        amount: draft.amount,
        description: draft.description.trim() || entry.savingsName,
        transactionDate: draft.date,
      }),
    });
  }
  if (draft.kind === "CARD_PURCHASE") {
    const body = JSON.stringify({
      categoryId: draft.categoryId,
      description: draft.description.trim(),
      totalAmount: draft.amount,
      installmentCount: draft.installments,
      purchaseDate: draft.date,
    });
    if (draft.purchaseId)
      return api(`/credit-cards/purchases/${draft.purchaseId}`, { method: "PATCH", body });
    return api(`/credit-cards/${draft.creditCardId}/purchases`, { method: "POST", body });
  }
  const body = JSON.stringify({
    accountId: draft.accountId,
    categoryId: draft.categoryId,
    type: draft.kind,
    amount: draft.amount,
    description: draft.description.trim(),
    transactionDate: draft.date,
    status: draft.status,
    dueDate: draft.status === "PENDING" ? (draft.dueDate ?? draft.date) : undefined,
  });
  if (draft.id) {
    const { type: _type, ...patch } = JSON.parse(body) as Record<string, unknown>;
    void _type;
    return api(`/transactions/${draft.id}`, { method: "PATCH", body: JSON.stringify(patch) });
  }
  return api("/transactions", { method: "POST", body });
}

export default function SheetScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const desktop = width >= layout.desktopBreakpoint;
  const [month, setMonth] = useState(localMonth());
  const [scope, setScope] = useState<Scope>("mine");
  const family = useFamily();
  const categories = useCategories();
  const query = useSheet(month, scope);
  const data = query.data;
  const [states, setStates] = useState<Record<string, RowState>>({});
  const [blanks, setBlanks] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState<{ draft: Draft; sectionKey?: string } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [view, setView] = useState<View_>("overview");
  const [exporting, setExporting] = useState(false);
  const warnedFamily = useRef<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  // The "Lançamentos" tab (and screens that send the person here, such as
  // the month wizard) always land on the main page: the summary cards.
  useEffect(
    () =>
      sheetHome.subscribe(() => {
        setView("overview");
        setEditing(null);
        setEditError(null);
        scroll.current?.scrollTo({ y: 0, animated: false });
      }),
    [],
  );

  // A card opened inside the sheet is not a screen of its own: the phone's
  // back button/gesture closes it and returns to the sheet's main page,
  // instead of leaving the tab. Only while this tab is on screen.
  useFocusEffect(
    useCallback(() => {
      if (view === "overview") return undefined;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        setView("overview");
        scroll.current?.scrollTo({ y: 0, animated: false });
        return true;
      });
      return () => subscription.remove();
    }, [view]),
  );

  const expenseCategory = (categories.data ?? []).find((item) => item.type === "EXPENSE")?.id;
  const sheetKey = useMemo(() => ["sheet", month, scope], [month, scope]);

  const mark = useCallback((key: string, state: RowState) => {
    setStates((current) => ({ ...current, [key]: state }));
    if (timers.current[key]) clearTimeout(timers.current[key]);
    if (state === "saved")
      timers.current[key] = setTimeout(
        () => setStates((current) => ({ ...current, [key]: undefined })),
        2500,
      );
  }, []);

  /** Shows the edit at once so totals move while the request is in flight. */
  const patchCache = (draft: Draft) => {
    if (!draft.id) return;
    client.setQueryData<Sheet>(sheetKey, (old) => {
      if (!old) return old;
      const patch = (rows: SheetRow[]) =>
        rows.map((row) =>
          row.id !== draft.id
            ? row
            : {
                ...row,
                description: draft.kind === "CARD_PURCHASE" ? row.description : draft.description,
                amount:
                  draft.kind === "CARD_PURCHASE" && draft.installments > 1 ? row.amount : draft.amount,
                date: draft.kind === "CARD_PURCHASE" ? row.date : draft.date,
                status: draft.status,
              },
        );
      return {
        ...old,
        incomes: patch(old.incomes),
        accountRows: patch(old.accountRows),
        cardRows: patch(old.cardRows),
        savings: patch(old.savings),
      };
    });
  };

  const saveDraft = async (draft: Draft, after?: () => void) => {
    mark(draft.key, "saving");
    setEditError(null);
    patchCache(draft);
    try {
      await persist(draft);
      mark(draft.key, "saved");
      await invalidateFinance(client);
      after?.();
      return true;
    } catch (error) {
      mark(draft.key, "error");
      const message = error instanceof Error ? error.message : common.genericError;
      setEditError(message);
      toast(message);
      await client.invalidateQueries({ queryKey: ["sheet"] });
      return false;
    }
  };

  const removeRow = (row: SheetRow) => {
    const draft = draftFromRow(row);
    confirmAction(row.kind === "SAVING" ? common.dialogs.deleteEntryBalance : common.dialogs.deleteEntryUndo, () => {
      void (async () => {
        try {
          if (row.kind === "SAVING")
            await api(`/transfers/${row.transferGroupId}`, { method: "DELETE" });
          else if (row.purchase)
            await api(`/credit-cards/purchases/${row.purchase.id}`, { method: "DELETE" });
          else await api(`/transactions/${row.id}`, { method: "DELETE" });
          setEditing(null);
          await invalidateFinance(client);
          toast(
            t.deleted,
            row.kind === "SAVING"
              ? undefined
              : {
                  actionLabel: common.undo,
                  onAction: () =>
                    void persist({ ...draft, id: undefined, purchaseId: undefined })
                      .then(() => invalidateFinance(client))
                      .catch(() => toast(common.genericError)),
                },
          );
        } catch (error) {
          toast(error instanceof Error ? error.message : common.genericError);
        }
      })();
    }, { title: common.dialogs.deleteEntry, confirmLabel: common.dialogs.delete });
  };

  const sections = useMemo<Section[]>(() => {
    if (!data) return [];
    const spend = data.accounts.filter((item) => !isSavingsAccount(item));
    const firstOwn = spend.find((item) => item.editable);
    const blank = (over: Partial<Draft> & Pick<Draft, "key" | "kind">): Draft => ({
      description: "",
      amount: "",
      date: defaultDateIn(month),
      status: "PAID",
      installments: 1,
      readOnly: false,
      locked: false,
      ...over,
    });
    const list: Section[] = [
      {
        key: "incomes",
        title: t.sections.incomes,
        rows: data.incomes,
        total: sumMoney(data.incomes.map((row) => row.amount)),
        icon: "arrow-down-circle-outline" as const,
        tone: "success" as const,
        blank: firstOwn
          ? blank({ key: "new-incomes", kind: "INCOME", accountId: firstOwn.id })
          : null,
      },
      ...spend.map((account) => {
        const rows = data.accountRows.filter((row) => row.accountId === account.id);
        return {
          key: `account-${account.id}`,
          title: t.sections.account(account.name),
          subtitle: account.editable ? undefined : t.sharedAccount,
          icon: "wallet-outline" as const,
          tone: "danger" as const,
          rows,
          total: sumMoney(rows.map((row) => row.amount)),
          blank: account.editable
            ? blank({ key: `new-account-${account.id}`, kind: "EXPENSE", accountId: account.id })
            : null,
        };
      }),
      ...data.cards.map((card) => {
        const rows = data.cardRows.filter((row) => row.creditCardId === card.id);
        return {
          key: `card-${card.id}`,
          title: t.sections.card(card.name),
          icon: "card-outline" as const,
          tone: "danger" as const,
          subtitle: card.invoice
            ? card.invoice.status === "PAID"
              ? t.invoicePaid
              : `${t.invoice(formatCurrency(card.invoice.total))} · ${t.invoiceDue(formatDate(card.invoice.dueDate))}`
            : undefined,
          rows,
          total: sumMoney(rows.map((row) => row.amount)),
          blank:
            card.editable && card.invoice?.status !== "PAID"
              ? blank({
                  key: `new-card-${card.id}`,
                  kind: "CARD_PURCHASE",
                  creditCardId: card.id,
                  categoryId: expenseCategory,
                })
              : null,
        };
      }),
      {
        key: "savings",
        title: t.sections.savings,
        rows: data.savings,
        total: sumMoney(data.savings.map((row) => row.amount)),
        blank: null,
        addTo: "saving" as const,
        icon: "cash-outline" as const,
        tone: "primary" as const,
      },
    ];
    return list;
  }, [data, expenseCategory, month]);

  const blankFor = (section: Section) =>
    section.blank ? (blanks[section.key] ?? section.blank) : null;

  const changeBlank = (section: Section, patch: Partial<Draft>, commit: boolean) => {
    const current = blankFor(section);
    if (!current) return;
    const next = { ...current, ...patch };
    setBlanks((all) => ({ ...all, [section.key]: next }));
    if (commit && isValid(next))
      void saveDraft(next, () =>
        setBlanks((all) => {
          const { [section.key]: _gone, ...rest } = all;
          void _gone;
          return rest;
        }),
      );
  };

  const changeRow = (row: SheetRow, patch: Partial<Draft>) => {
    const next = { ...draftFromRow(row), ...patch };
    if (patch.amount !== undefined) next.amount = parseMoneyInput(patch.amount);
    if (!isValid(next)) return;
    void saveDraft(next);
  };

  const hasFamily = Boolean(family.data?.family);
  const allEmpty = sections.every((section) => !section.rows.length);

  useEffect(() => {
    const key = `${month}:${scope}`;
    if (scope !== "family" || !data || !allEmpty || warnedFamily.current === key) return;
    warnedFamily.current = key;
    toast(t.familyEmpty);
  }, [allEmpty, data, month, scope, toast]);
  const rowsForTotals = {
    incomes: data?.incomes ?? [],
    accountRows: data?.accountRows ?? [],
    cardRows: data?.cardRows ?? [],
    savings: data?.savings ?? [],
  };
  const editingRow =
    editing?.draft.id && data
      ? [...data.incomes, ...data.accountRows, ...data.cardRows, ...data.savings].find(
          (row) => row.id === editing.draft.id,
        )
      : undefined;

  const renderSection = (section: Section) => {
    const blank = blankFor(section);
    return (
      <View key={section.key}>
        <SectionHeader
          title={section.title}
          subtitle={section.subtitle}
          total={section.total}
        />
        {desktop && (section.rows.length || blank) ? (
          <View style={[styles.columns, { borderBottomColor: colors.border }]}>
            {[
              [t.columns.date, 72],
              [t.columns.description, 0],
              [t.columns.category, 150],
              [t.columns.amount, 112],
              [t.columns.status, 84],
            ].map(([label, w]) => (
              <Text
                key={String(label)}
                style={[
                  { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
                  w ? { width: Number(w) } : { flex: 1 },
                ]}
              >
                {label}
              </Text>
            ))}
            <View style={{ width: 110 + touch.min - 8 }} />
          </View>
        ) : null}
        {section.rows.map((row) => {
          const draft = draftFromRow(row);
          return desktop ? (
            <RowTable
              key={row.id}
              row={row}
              draft={draft}
              state={states[row.id]}
              month={month}
              onChange={(patch, commit) => commit && changeRow(row, patch)}
              onOpen={() => setEditing({ draft })}
              onDelete={() => removeRow(row)}
            />
          ) : (
            <RowCard
              key={row.id}
              row={row}
              state={states[row.id]}
              onPress={() => setEditing({ draft })}
            />
          );
        })}
        {desktop && blank ? (
          <RowTable
            row={null}
            draft={blank}
            state={states[blank.key]}
            month={month}
            onChange={(patch, commit) => {
              const next = { ...patch };
              if (next.amount !== undefined) next.amount = parseMoneyInput(next.amount);
              changeBlank(section, next, commit);
            }}
            onOpen={() => setEditing({ draft: blank, sectionKey: section.key })}
            onDelete={null}
          />
        ) : null}
        {!desktop && blank ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing({ draft: blank, sectionKey: section.key })}
            style={[styles.add, { borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
              {t.newLine}
            </Text>
          </Pressable>
        ) : null}
        {section.addTo === "saving" ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/new-entry", params: { kind: "SAVING" } })}
            style={[styles.add, { borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
              {entry.titles.SAVING}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const inSection =
    view !== "overview" && view !== "all"
      ? sections.find((section) => section.key === view)
      : undefined;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.page}>
        <View style={styles.head}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text, flex: 1 }]}>
              {t.title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={exportCopy.buttonLabel}
              onPress={() => setExporting(true)}
              style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Ionicons name="download-outline" size={20} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>
                {exportCopy.button}
              </Text>
            </Pressable>
          </View>
          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={familyCopy.filters.previousMonth}
              hitSlop={spacing.sm}
              onPress={() => setMonth((value) => shiftMonth(value, -1))}
              style={[styles.arrow, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.monthLabel, { color: colors.text }]}
            >
              {monthLabel(month)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={familyCopy.filters.nextMonth}
              hitSlop={spacing.sm}
              onPress={() => setMonth((value) => shiftMonth(value, 1))}
              style={[styles.arrow, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Ionicons name="chevron-forward" size={24} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.tools}>
            {hasFamily ? (
              <View style={{ flex: 1 }}>
                <Segmented
                  label={t.mine}
                  value={scope}
                  onChange={setScope}
                  options={[
                    { value: "mine", label: t.mine },
                    { value: "family", label: t.family },
                  ]}
                />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(tabs)/transactions")}
              style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Ionicons name="search-outline" size={20} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>
                {t.findAndFilter}
              </Text>
            </Pressable>
          </View>
        </View>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {data?.truncated ? (
            <Text style={{ color: colors.warning, fontSize: typography.label, fontWeight: "700" }}>
              {t.truncated}
            </Text>
          ) : null}
          {query.isLoading && !data ? (
            <View style={styles.loading} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.primary} />
              <Text style={{ color: colors.textMuted, fontSize: typography.body }}>
                {common.loadingMessages.sheet(monthLabel(month))}
              </Text>
            </View>
          ) : null}
          {query.isError && !data ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ color: colors.danger, fontSize: typography.body }}>
                {query.error.message}
              </Text>
              <Button label={common.tryAgain} onPress={() => void query.refetch()} />
            </View>
          ) : null}
          {data && allEmpty ? (
            <View style={{ gap: 2 }}>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>
                {t.empty}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: typography.body }}>
                {t.emptyHint}
              </Text>
            </View>
          ) : null}
          {data && !allEmpty && !inSection ? (
            view === "all" ? null : (
              <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
                {scope === "family" ? t.familyHint : t.overviewHint}
              </Text>
            )
          ) : null}
          {inSection || view === "all" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setView("overview")}
              style={styles.back}
            >
              <Ionicons name="chevron-back" size={20} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
                {t.backToCards}
              </Text>
            </Pressable>
          ) : null}
          {view === "all" ? sections.map(renderSection) : null}
          {inSection ? renderSection(inSection) : null}
          {data && view !== "all" && !inSection ? (
            <>
              <View style={styles.grid}>
                {sections.map((section) => (
                  <SummaryCard
                    key={section.key}
                    section={section}
                    wide={desktop}
                    onPress={() => setView(section.key)}
                  />
                ))}
              </View>
              {allEmpty ? null : (
                <Button
                  label={t.fullView}
                  variant="soft"
                  onPress={() => setView("all")}
                />
              )}
            </>
          ) : null}
        </ScrollView>
        <Totals rows={rowsForTotals} />
      </View>
      <ExportSheet
        visible={exporting}
        onClose={() => setExporting(false)}
        month={month}
        scope={scope}
      />
      <EditSheet
        draft={editing?.draft ?? null}
        visible={Boolean(editing)}
        title={editing?.draft.id ? t.editTitle : t.newLine.replace("+ ", "")}
        categories={categories.data ?? []}
        paymentLabel={editingRow?.accountName ?? undefined}
        busy={editing ? states[editing.draft.key] === "saving" : false}
        error={editError}
        onClose={() => {
          setEditing(null);
          setEditError(null);
        }}
        onSave={(draft) =>
          void saveDraft(draft, () => {
            setEditing(null);
            if (editing?.sectionKey)
              setBlanks((all) => {
                const { [editing.sectionKey as string]: _gone, ...rest } = all;
                void _gone;
                return rest;
              });
          })
        }
        onDelete={editingRow ? () => removeRow(editingRow) : null}
      />
    </SafeAreaView>
  );
}

function SummaryCard({
  section,
  wide,
  onPress,
}: {
  section: Section;
  wide: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const accent =
    section.tone === "success"
      ? colors.success
      : section.tone === "danger"
        ? colors.danger
        : colors.primary;
  const soft =
    section.tone === "success"
      ? colors.successSoft
      : section.tone === "danger"
        ? colors.dangerSoft
        : colors.primarySoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${section.title}, ${formatCurrency(section.total)}, ${t.entries(section.rows.length)}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.summary,
        {
          flexBasis: wide ? "31%" : "47%",
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.summaryTop}>
        <View style={[styles.summaryIcon, { backgroundColor: soft }]}>
          <Ionicons name={section.icon} size={20} color={accent} />
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
      <Text numberOfLines={1} style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
        {section.title}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ color: accent, fontWeight: "800", fontSize: typography.title }}
      >
        {formatCurrency(section.total)}
      </Text>
      <Text numberOfLines={2} style={{ color: colors.textMuted, fontSize: typography.caption }}>
        {section.subtitle ? `${section.subtitle} · ` : ""}
        {t.entries(section.rows.length)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  back: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xxs,
    alignSelf: "flex-start",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginVertical: spacing.xs },
  summary: {
    flexGrow: 1,
    minHeight: 132,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.xxs,
  },
  summaryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  summaryIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xxs,
  },
  page: {
    flex: 1,
    width: "100%",
    maxWidth: layout.contentMaxWidth,
    alignSelf: "center",
  },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { fontSize: typography.headline + 2, fontWeight: "800", letterSpacing: -0.7 },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  monthLabel: { flex: 1, textAlign: "center", fontWeight: "800", fontSize: typography.title },
  arrow: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tools: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  search: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xs },
  columns: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderBottomWidth: 1,
    paddingBottom: spacing.xxs,
  },
  add: {
    minHeight: touch.min,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    marginTop: spacing.xxs,
  },
});
