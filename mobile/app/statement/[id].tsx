import { Ionicons } from "@expo/vector-icons";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomSheet } from "../../src/components/bottom-sheet";
import { SAVINGS_KINDS } from "../../src/components/create-resource-sheet";
import { CategoryPicker } from "../../src/components/category-picker";
import { PaymentPicker } from "../../src/components/payment-picker";
import { StepHeader } from "../../src/components/step-header";
import { useToast } from "../../src/components/toast";
import { Button, confirmAction, DescriptionField, ErrorText } from "../../src/components/ui";
import { clipDescription } from "../../src/constants/limits";
import { common } from "../../src/i18n/common";
import { importer as t } from "../../src/i18n/import";
import { api } from "../../src/services/api";
import {
  useAccounts,
  useCards,
  useCategories,
  type CardDetail,
} from "../../src/services/family";
import {
  invalidateFinance,
  isSavingsAccount,
  type ConfirmAction,
  type ImportDetail,
  type ImportLine,
} from "../../src/services/finance";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../../src/theme/tokens";
import { formatCurrency, subtractMoney } from "../../src/utils/currency";
import { formatDate, formatDay } from "../../src/utils/date";
import { goBackOr } from "../../src/utils/navigation";

const OUT_ACTIONS: ConfirmAction[] = ["EXPENSE", "SAVING", "INVOICE_PAYMENT", "TRANSFER", "MATCH"];
const IN_ACTIONS: ConfirmAction[] = ["INCOME", "TRANSFER", "MATCH"];

function ReviewLine({
  importId,
  line,
  accountId,
  onDone,
}: {
  importId: string;
  line: ImportLine;
  accountId: string;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts("mine");
  const cards = useCards("mine");
  const categories = useCategories();
  const actions = line.direction === "OUT" ? OUT_ACTIONS : IN_ACTIONS;
  const suggested = (actions as string[]).includes(line.suggestedKind ?? "")
    ? (line.suggestedKind as ConfirmAction)
    : line.direction === "OUT"
      ? "EXPENSE"
      : "INCOME";
  const [action, setAction] = useState<ConfirmAction>(suggested);
  const [description, setDescription] = useState(clipDescription(line.description));
  const [categoryId, setCategoryId] = useState<string | undefined>(line.suggestedCategoryId ?? undefined);
  const [destination, setDestination] = useState<string>();
  const [invoiceId, setInvoiceId] = useState<string>();
  const [learn, setLearn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = (accounts.data ?? []).filter((item) => item.id !== accountId);
  const savings = others.filter(isSavingsAccount);
  const invoiceQueries = useQueries({
    queries: (cards.data ?? []).map((card) => ({
      queryKey: ["credit-cards", "detail", card.id],
      queryFn: () => api<CardDetail>(`/credit-cards/${card.id}`),
      enabled: action === "INVOICE_PAYMENT",
    })),
  });
  const invoices = invoiceQueries.flatMap((query, index) =>
    (query.data?.invoices ?? [])
      .filter((invoice) => invoice.status !== "PAID")
      .map((invoice) => ({ ...invoice, cardName: cards.data?.[index]?.name ?? "" })),
  );
  const incoming = line.direction === "IN";
  const typed = (categories.data ?? []).filter((item) => item.type === (incoming ? "INCOME" : "EXPENSE"));
  const needsCategory = action === "EXPENSE" || action === "INCOME";
  const valid =
    (needsCategory && description.trim().length >= 1) ||
    (action === "SAVING" && Boolean(destination)) ||
    (action === "TRANSFER" && Boolean(destination)) ||
    (action === "INVOICE_PAYMENT" && Boolean(invoiceId)) ||
    (action === "MATCH" && Boolean(line.matchTransactionId));

  const call = async (path: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ warning?: string } | undefined>(
        `/statement-imports/${importId}/lines/${line.id}/${path}`,
        { method: "POST", body: body ? JSON.stringify(body) : undefined },
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await invalidateFinance(client);
      if (result?.warning) toast(t.warningInvoice);
      onDone();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const confirm = () =>
    void call("confirm", {
      action,
      description: description.trim() || undefined,
      categoryId: needsCategory ? categoryId : undefined,
      destinationAccountId: action === "SAVING" || action === "TRANSFER" ? destination : undefined,
      invoiceId: action === "INVOICE_PAYMENT" ? invoiceId : undefined,
      matchTransactionId: action === "MATCH" ? (line.matchTransactionId ?? undefined) : undefined,
      learnRule: needsCategory && Boolean(categoryId) && learn,
    });

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={[styles.statement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={{ color: colors.textMuted, fontSize: typography.label, fontWeight: "700" }}>
          {formatDate(line.date)} · {incoming ? t.incoming : t.outgoing}
        </Text>
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>{line.description}</Text>
        <Text style={{ color: incoming ? colors.success : colors.danger, fontWeight: "800", fontSize: typography.display }}>
          {incoming ? "+" : "−"} {formatCurrency(line.amount)}
        </Text>
      </View>
      <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>{t.question}</Text>
      <View style={{ gap: spacing.xs }}>
        {actions.map((option) => {
          const active = option === action;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => setAction(option)}
              style={[styles.option, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}
            >
              <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: "800", fontSize: typography.body, flex: 1 }}>
                {t.actions[option]}
              </Text>
              {option === suggested ? (
                <Text style={{ color: active ? colors.onPrimary : colors.primary, fontSize: typography.caption, fontWeight: "800" }}>{t.suggestionBadge}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {needsCategory ? (
        <View style={{ gap: spacing.md }}>
          <DescriptionField label={t.description} value={description} onChangeText={setDescription} />
          <CategoryPicker categories={typed} value={categoryId} onChange={setCategoryId} label={t.category} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: learn }}
            onPress={() => setLearn((value) => !value)}
            style={styles.check}
          >
            <View style={[styles.box, { borderColor: colors.primary, backgroundColor: learn ? colors.primary : "transparent" }]}>
              {learn ? <Text style={{ color: colors.onPrimary, fontWeight: "800" }}>✓</Text> : null}
            </View>
            <Text style={{ color: colors.text, fontSize: typography.body, flex: 1 }}>{t.learn}</Text>
          </Pressable>
        </View>
      ) : null}
      {action === "SAVING" ? (
        <>
          {savings.length ? null : (
            <Text style={{ color: colors.warning, fontSize: typography.body, fontWeight: "700" }}>{t.noSavings}</Text>
          )}
          <PaymentPicker label={t.chooseSavings} accounts={savings} cards={[]} allowCards={false} creatable={SAVINGS_KINDS} value={destination ? { kind: "account", id: destination } : null} onChange={(choice) => setDestination(choice.id)} />
        </>
      ) : null}
      {action === "TRANSFER" ? (
        <PaymentPicker label={t.chooseAccount2} accounts={others} cards={[]} allowCards={false} value={destination ? { kind: "account", id: destination } : null} onChange={(choice) => setDestination(choice.id)} />
      ) : null}
      {action === "INVOICE_PAYMENT" ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: typography.label }}>{t.chooseInvoice}</Text>
          {invoices.length ? (
            invoices.map((invoice) => {
              const active = invoice.id === invoiceId;
              return (
                <Pressable key={invoice.id} accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={() => setInvoiceId(invoice.id)} style={[styles.option, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}>
                  <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: "700", fontSize: typography.body, flex: 1 }}>
                    {invoice.cardName} · vence {formatDate(invoice.dueDate)} · {formatCurrency(invoice.total)}
                  </Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{t.noInvoices}</Text>
          )}
        </View>
      ) : null}
      {action === "MATCH" ? (
        line.matchTransaction ? (
          <View style={[styles.statement, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{t.matchWith}</Text>
            <Text style={{ color: colors.text, fontSize: typography.body }}>
              {line.matchTransaction.description} · {formatDate(line.matchTransaction.transactionDate)}
            </Text>
          </View>
        ) : (
          <Text style={{ color: colors.warning, fontSize: typography.body, fontWeight: "700" }}>{t.matchNone}</Text>
        )
      ) : null}
      <ErrorText error={error} />
      <Button label={busy ? common.saving : t.confirm} disabled={!valid || busy} onPress={confirm} />
      <Button variant="soft" label={t.actions.SKIP} disabled={busy} onPress={() => void call("skip")} />
    </View>
  );
}

/** A line can be approved straight from the list when the suggestion is complete. */
function quickAction(line: ImportLine): ConfirmAction | null {
  if (line.suggestedKind === "MATCH" && line.matchTransactionId) return "MATCH";
  if (
    (line.suggestedKind === "EXPENSE" || line.suggestedKind === "INCOME") &&
    line.suggestedCategoryId
  )
    return line.suggestedKind;
  return null;
}

function SummaryLine({
  line,
  categoryName,
  selected,
  onToggle,
  onOpen,
  onSkip,
}: {
  line: ImportLine;
  categoryName?: string;
  selected: boolean;
  onToggle: (() => void) | null;
  onOpen: () => void;
  onSkip: () => void;
}) {
  const { colors } = useTheme();
  const incoming = line.direction === "IN";
  const action = quickAction(line);
  const detail = action
    ? action === "MATCH"
      ? t.actions.MATCH
      : (categoryName ?? t.actions[action])
    : line.suggestedKind && line.suggestedKind in t.actions
      ? `${t.actions[line.suggestedKind as ConfirmAction]} · ${t.needsReview}`
      : t.needsReview;
  const label = `${clipDescription(line.description)}, ${formatCurrency(line.amount)}`;
  // The whole card is the touch target: it toggles a line the AI fully
  // suggested, and opens the adjust sheet for one that still needs review.
  return (
    <Pressable
      accessibilityRole={onToggle ? "checkbox" : "button"}
      accessibilityState={onToggle ? { checked: selected } : undefined}
      accessibilityLabel={label}
      accessibilityHint={onToggle ? undefined : t.adjust}
      onPress={onToggle ?? onOpen}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surface,
          borderColor: selected ? colors.primary : onToggle ? colors.border : colors.warning,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={styles.cardTop}>
        {onToggle ? (
          <View
            style={[
              styles.box,
              {
                borderColor: colors.primary,
                backgroundColor: selected ? colors.primary : "transparent",
              },
            ]}
          >
            {selected ? <Ionicons name="checkmark" size={20} color={colors.onPrimary} /> : null}
          </View>
        ) : (
          <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
            <Text style={{ color: colors.warning, fontSize: typography.caption, fontWeight: "800" }}>{t.reviewBadge}</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <Text numberOfLines={2} style={{ color: colors.text, fontWeight: "700", fontSize: typography.body }}>
            {clipDescription(line.description)}
          </Text>
          <Text numberOfLines={2} style={{ color: action ? colors.textMuted : colors.warning, fontSize: typography.label, fontWeight: action ? "500" : "700" }}>
            {formatDay(line.date)} · {detail}
          </Text>
        </View>
        <Text style={{ color: incoming ? colors.success : colors.danger, fontWeight: "800", fontSize: typography.title }}>
          {incoming ? "+" : "−"}
          {formatCurrency(line.amount)}
        </Text>
      </View>
      <View style={styles.cardActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.adjust}: ${label}`}
          onPress={onOpen}
          style={({ pressed }) => [styles.cardAction, { opacity: pressed ? 0.75 : 1 }]}
        >
          <Ionicons name="create-outline" size={20} color={colors.primary} />
          <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>{t.adjustShort}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.actions.SKIP}: ${label}`}
          onPress={onSkip}
          style={({ pressed }) => [styles.cardAction, { opacity: pressed ? 0.75 : 1 }]}
        >
          <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted, fontWeight: "700", fontSize: typography.label }}>{t.actions.SKIP}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

export default function StatementReview() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const categories = useCategories();
  const detail = useQuery({
    queryKey: ["statement-imports", id],
    queryFn: () => api<ImportDetail>(`/statement-imports/${id}`),
    enabled: Boolean(id),
  });
  const [unselected, setUnselected] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<ImportLine | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lines = useMemo(() => detail.data?.lines ?? [], [detail.data]);
  const categoryName = useMemo(
    () => new Map((categories.data ?? []).map((item) => [item.id, item.name])),
    [categories.data],
  );

  if (detail.isLoading)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <Text style={{ color: colors.textMuted, padding: spacing.lg, fontSize: typography.body }}>{common.loadingMessages.statement}</Text>
      </SafeAreaView>
    );
  if (!detail.data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.content}>
          <ErrorText error={detail.error} />
          <Button label={common.tryAgain} onPress={() => void detail.refetch()} />
        </View>
      </SafeAreaView>
    );

  const data = detail.data;
  const pending = lines.filter((line) => line.status === "PENDING");
  const handled = lines.filter((line) => line.status !== "PENDING");
  const chosen = pending.filter((line) => quickAction(line) && !unselected.has(line.id));
  const done = !pending.length || data.status === "DONE";
  const toggle = (line: ImportLine) =>
    setUnselected((current) => {
      const next = new Set(current);
      if (next.has(line.id)) next.delete(line.id);
      else next.add(line.id);
      return next;
    });
  const refresh = async () => {
    await invalidateFinance(client);
    await detail.refetch();
  };

  const approve = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ confirmed: number; warnings: string[] }>(
        `/statement-imports/${data.id}/confirm-batch`,
        {
          method: "POST",
          body: JSON.stringify({
            items: chosen.map((line) => {
              const action = quickAction(line) as ConfirmAction;
              return {
                lineId: line.id,
                action,
                description: clipDescription(line.description),
                categoryId: action === "MATCH" ? undefined : (line.suggestedCategoryId ?? undefined),
                matchTransactionId: action === "MATCH" ? (line.matchTransactionId ?? undefined) : undefined,
              };
            }),
          }),
        },
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(result.warnings.length ? t.warningInvoice : t.approved(result.confirmed));
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const skip = async (line: ImportLine) => {
    try {
      await api(`/statement-imports/${data.id}/lines/${line.id}/skip`, { method: "POST" });
      toast(t.skipped, {
        actionLabel: common.undo,
        onAction: () =>
          void api(`/statement-imports/${data.id}/lines/${line.id}/undo`, { method: "POST" }).then(refresh),
      });
      await refresh();
    } catch (failure) {
      toast(failure instanceof Error ? failure.message : common.genericError);
    }
  };

  const undo = async (target: ImportLine) => {
    await api(`/statement-imports/${data.id}/lines/${target.id}/undo`, { method: "POST" });
    await refresh();
  };

  if (done)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>{t.doneTitle}</Text>
          <View style={[styles.statement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {(
              [
                [t.summary.imported, data.counts.IMPORTED],
                [t.summary.matched, data.counts.MATCHED],
                [t.summary.skipped, data.counts.SKIPPED],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={styles.summaryRow}>
                <Text style={{ color: colors.text, fontSize: typography.body }}>{label}</Text>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>{value}</Text>
              </View>
            ))}
          </View>
          {data.balanceCheck ? (
            <View style={[styles.statement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{t.balanceTitle}</Text>
              <View style={styles.summaryRow}>
                <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{t.balanceStatement}</Text>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{formatCurrency(data.balanceCheck.statementBalance)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{t.balanceApp}</Text>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{formatCurrency(data.balanceCheck.appBalance)}</Text>
              </View>
              {subtractMoney(data.balanceCheck.statementBalance, data.balanceCheck.appBalance).replace("-", "") === "0.00" ? (
                <Text style={{ color: colors.success, fontWeight: "800", fontSize: typography.body }}>{t.balanceOk}</Text>
              ) : (
                <Text style={{ color: colors.warning, fontWeight: "700", fontSize: typography.body }}>{t.balanceDifferent}</Text>
              )}
            </View>
          ) : null}
          <Button label={t.openSheet} onPress={() => router.replace("/(tabs)/sheet")} />
          <Button variant="soft" label={t.title} onPress={() => router.replace("/import")} />
        </ScrollView>
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <StepHeader
          stepLabel={`${data.account.name} · ${data.fileName}`}
          current={handled.length}
          total={Math.max(lines.length, 1)}
          title={t.reviewTitle(pending.length)}
          hint={t.reviewHint}
        />
        <View style={styles.summaryRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              setUnselected(chosen.length ? new Set(pending.map((line) => line.id)) : new Set())
            }
            style={{ minHeight: touch.min, justifyContent: "center" }}
          >
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>
              {chosen.length ? t.selectNone : t.selectAll}
            </Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {t.selectedCount(chosen.length)}
          </Text>
        </View>
        <View style={{ gap: spacing.sm }}>
          {pending.map((line) => (
            <SummaryLine
              key={line.id}
              line={line}
              categoryName={line.suggestedCategoryId ? categoryName.get(line.suggestedCategoryId) : undefined}
              selected={Boolean(quickAction(line)) && !unselected.has(line.id)}
              onToggle={quickAction(line) ? () => toggle(line) : null}
              onOpen={() => setOpened(line)}
              onSkip={() => void skip(line)}
            />
          ))}
        </View>
        {handled.length ? (
          <View style={{ gap: spacing.xs }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showDone }}
              onPress={() => setShowDone((value) => !value)}
              style={[styles.summaryRow, { minHeight: touch.min }]}
            >
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{t.handled(handled.length)}</Text>
              <Ionicons name={showDone ? "chevron-up" : "chevron-down"} size={20} color={colors.textMuted} />
            </Pressable>
            {showDone
              ? handled.map((line) => (
                  <View key={line.id} style={[styles.line, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text numberOfLines={1} style={{ color: colors.text, fontWeight: "700", fontSize: typography.body }}>{clipDescription(line.description)}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
                        {formatDay(line.date)} · {line.status === "SKIPPED" ? t.actions.SKIP : line.status === "MATCHED" ? t.actions.MATCH : t.summary.imported}
                      </Text>
                    </View>
                    <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>{formatCurrency(line.amount)}</Text>
                    {line.status !== "IMPORTED" ? (
                      <Pressable accessibilityRole="button" onPress={() => void undo(line)} style={styles.skip}>
                        <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>{t.undoLine}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              : null}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            confirmAction(
              t.discardConfirm,
              () =>
                void api(`/statement-imports/${data.id}`, { method: "DELETE" })
                  .then(() => invalidateFinance(client))
                  .then(() => goBackOr("/(tabs)")),
              { title: common.dialogs.discardImport, confirmLabel: common.dialogs.discard },
            )
          }
          style={{ minHeight: touch.min, justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ color: colors.danger, fontWeight: "700", fontSize: typography.label }}>{t.discard}</Text>
        </Pressable>
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <View style={styles.footerInner}>
          <ErrorText error={error} />
          <Button
            label={busy ? common.saving : t.approve(chosen.length)}
            disabled={busy || !chosen.length}
            onPress={() => void approve()}
          />
        </View>
      </View>
      <BottomSheet visible={Boolean(opened)} title={t.adjust} onClose={() => setOpened(null)}>
        {opened ? (
          <ReviewLine
            key={opened.id}
            importId={data.id}
            line={opened}
            accountId={data.accountId}
            onDone={() => {
              setOpened(null);
              void detail.refetch();
            }}
          />
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
  statement: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs },
  option: { minHeight: touch.min + 8, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.sm },
  check: { minHeight: touch.min, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  box: { width: 28, height: 28, borderRadius: radius.sm, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  line: { minHeight: touch.min + 16, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderRadius: radius.lg, paddingVertical: spacing.xs, paddingHorizontal: spacing.md },
  card: { minHeight: touch.min * 2, borderWidth: 2, borderRadius: radius.xl, paddingTop: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.xxs, gap: spacing.xs },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  cardActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.xs },
  cardAction: { minHeight: touch.min, flexDirection: "row", alignItems: "center", gap: spacing.xxs, paddingHorizontal: spacing.xs },
  badge: { flexDirection: "row", alignItems: "center", gap: spacing.xxs, borderRadius: radius.pill, paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs },
  skip: { minWidth: touch.min - 8, minHeight: touch.min, alignItems: "center", justifyContent: "center" },
  footer: { borderTopWidth: 1, padding: spacing.lg },
  footerInner: { gap: spacing.sm, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
});
