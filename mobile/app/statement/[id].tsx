import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryPicker } from "../../src/components/category-picker";
import { PaymentPicker } from "../../src/components/payment-picker";
import { StepHeader } from "../../src/components/step-header";
import { useToast } from "../../src/components/toast";
import { Button, confirmAction, ErrorText, Field } from "../../src/components/ui";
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
import { formatCurrency } from "../../src/utils/currency";
import { formatDate } from "../../src/utils/date";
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
  const [description, setDescription] = useState(line.description);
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
          <Field label={t.description} value={description} onChangeText={setDescription} maxLength={160} />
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
        savings.length ? (
          <PaymentPicker label={t.chooseSavings} accounts={savings} cards={[]} allowCards={false} value={destination ? { kind: "account", id: destination } : null} onChange={(choice) => setDestination(choice.id)} />
        ) : (
          <Text style={{ color: colors.warning, fontSize: typography.body, fontWeight: "700" }}>{t.noSavings}</Text>
        )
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

export default function StatementReview() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useQuery({
    queryKey: ["statement-imports", id],
    queryFn: () => api<ImportDetail>(`/statement-imports/${id}`),
    enabled: Boolean(id),
  });
  const [cursor, setCursor] = useState<number | null>(null);
  const lines = useMemo(() => detail.data?.lines ?? [], [detail.data]);

  if (cursor === null && detail.data) {
    const first = detail.data.lines.findIndex((line) => line.status === "PENDING");
    setCursor(first < 0 ? detail.data.lines.length : first);
  }

  const advance = async () => {
    const fresh = (await detail.refetch()).data;
    const list = fresh?.lines ?? [];
    const from = cursor ?? 0;
    let next = list.findIndex((line, index) => index > from && line.status === "PENDING");
    if (next < 0) next = list.findIndex((line) => line.status === "PENDING");
    setCursor(next < 0 ? list.length : next);
  };

  if (detail.isLoading || cursor === null)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <Text style={{ color: colors.textMuted, padding: spacing.lg, fontSize: typography.body }}>{common.loading}</Text>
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
  const line = lines[cursor];
  const done = cursor >= lines.length || data.status === "DONE";

  const undo = async (target: ImportLine) => {
    await api(`/statement-imports/${data.id}/lines/${target.id}/undo`, { method: "POST" });
    await detail.refetch();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!done && line ? (
          <>
            <StepHeader
              stepLabel={`${data.account.name} · ${data.fileName}`}
              current={cursor + 1}
              total={Math.max(lines.length, 1)}
              title={t.progress(cursor + 1, lines.length)}
            />
            {line.status === "PENDING" ? (
              <ReviewLine key={line.id} importId={data.id} line={line} accountId={data.accountId} onDone={() => void advance()} />
            ) : (
              <View style={{ gap: spacing.md }}>
                <View style={[styles.statement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={{ color: colors.textMuted, fontSize: typography.label }}>{formatDate(line.date)}</Text>
                  <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>{line.description}</Text>
                  <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>{formatCurrency(line.amount)}</Text>
                  <Text style={{ color: colors.success, fontWeight: "800", fontSize: typography.body }}>
                    {line.status === "SKIPPED" ? t.actions.SKIP : line.status === "MATCHED" ? t.actions.MATCH : t.alreadySaved}
                  </Text>
                </View>
                {line.status !== "IMPORTED" ? (
                  <Button variant="danger" label={t.undoLine} onPress={() => void undo(line)} />
                ) : null}
                <Button label={common.next} onPress={() => void advance()} />
              </View>
            )}
            <View style={styles.row}>
              {cursor > 0 ? (
                <View style={{ flex: 1 }}>
                  <Button variant="soft" label={t.previous} onPress={() => setCursor(cursor - 1)} />
                </View>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                confirmAction(t.discardConfirm, () =>
                  void api(`/statement-imports/${data.id}`, { method: "DELETE" })
                    .then(() => invalidateFinance(client))
                    .then(() => goBackOr("/(tabs)")),
                )
              }
              style={{ minHeight: touch.min, justifyContent: "center", alignItems: "center" }}
            >
              <Text style={{ color: colors.danger, fontWeight: "700", fontSize: typography.label }}>{t.discard}</Text>
            </Pressable>
          </>
        ) : (
          <View style={{ gap: spacing.lg }}>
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
                {Number(data.balanceCheck.statementBalance) === Number(data.balanceCheck.appBalance) ? (
                  <Text style={{ color: colors.success, fontWeight: "800", fontSize: typography.body }}>{t.balanceOk}</Text>
                ) : (
                  <Text style={{ color: colors.warning, fontWeight: "700", fontSize: typography.body }}>{t.balanceDifferent}</Text>
                )}
              </View>
            ) : null}
            <Button label={t.openSheet} onPress={() => router.replace("/(tabs)/sheet")} />
            <Button variant="soft" label={t.title} onPress={() => router.replace("/import")} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
  statement: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs },
  option: { minHeight: touch.min + 8, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.sm },
  check: { minHeight: touch.min, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  box: { width: 28, height: 28, borderRadius: radius.sm, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: spacing.sm },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
