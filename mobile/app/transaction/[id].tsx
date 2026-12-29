import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ACCOUNT_KINDS, CreateResourceSheet } from "../../src/components/create-resource-sheet";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import { EditSheet } from "../../src/components/sheet-parts";
import { useToast } from "../../src/components/toast";
import { Button, confirmAction, ErrorText } from "../../src/components/ui";
import { common } from "../../src/i18n/common";
import { statement as t } from "../../src/i18n/statement";
import { api } from "../../src/services/api";
import {
  deleteWarning,
  draftFromTransaction,
  isInvoicePayment,
  persistDraft,
  type Draft,
} from "../../src/services/entries";
import { formatDate, useAccounts, useCategories } from "../../src/services/family";
import { invalidateFinance } from "../../src/services/finance";
import { cancelPaymentReminder } from "../../src/services/reminders";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { layout, radius, spacing, typography } from "../../src/theme/tokens";
import type { Profile, TransactionDetail } from "../../src/types/api";
import { formatCurrency } from "../../src/utils/currency";
import { isCancelled, isMoneyIn, kindLabel, signedAmount } from "../../src/utils/entry-display";
import { goBackOr } from "../../src/utils/navigation";

const backToList = () => goBackOr("/(tabs)/transactions");

/** What to say before deleting this entry, and on the button that does it. */
function warningFor(item: TransactionDetail, draft: Draft | null) {
  if (isInvoicePayment(item))
    return {
      title: common.dialogs.undoPayment,
      message: common.dialogs.undoPaymentBody,
      confirmLabel: common.dialogs.undoPaymentConfirm,
    };
  const kind = draft?.kind ?? "EXPENSE";
  return deleteWarning({
    // Without the other account there is only one balance to put back.
    kind: kind === "TRANSFER" && !item.counterpart ? "SAVING" : kind,
    installments: draft?.installments ?? 1,
  });
}

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [editingAccount, setEditingAccount] = useState(false);
  /** The entry is going away: keep what is on screen instead of asking for it again. */
  const [leaving, setLeaving] = useState(false);
  const categories = useCategories();
  const accounts = useAccounts("mine");
  const query = useQuery({
    queryKey: ["transaction", id],
    enabled: Boolean(id) && !demoMode && !leaving,
    queryFn: () => api<TransactionDetail>(`/transactions/${id}`),
  });
  const profile = useQuery({
    queryKey: ["profile"],
    enabled: !demoMode,
    queryFn: () => api<Profile>("/profile"),
  });
  const update = useMutation({
    mutationFn: persistDraft,
    // Editing a card purchase may recreate its installments with new ids.
    onMutate: () => setLeaving(Boolean(query.data?.installmentId)),
    onError: () => setLeaving(false),
    onSuccess: async () => {
      setEditing(null);
      if (query.data?.installmentId) backToList();
      await invalidateFinance(client);
      toast(t.updated);
    },
  });
  const duplicate = useMutation({
    mutationFn: () => api(`/transactions/${id}/duplicate`, { method: "POST" }),
    onSuccess: async () => {
      await invalidateFinance(client);
      toast(t.duplicated);
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/transactions/${id}`, { method: "DELETE" }),
    onMutate: () => setLeaving(true),
    onError: () => setLeaving(false),
    onSuccess: async () => {
      void cancelPaymentReminder(id);
      backToList();
      await invalidateFinance(client);
      toast(t.deleted);
    },
  });
  if (demoMode)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState message={t.demo} retry={backToList} />
      </SafeAreaView>
    );
  if (query.isLoading) return <LoadingState label={common.loadingMessages.transaction} />;
  if (query.isError || !query.data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorState
          message={query.error?.message ?? t.notFound}
          retry={() => void query.refetch()}
        />
      </SafeAreaView>
    );
  const item = query.data;
  const me = profile.data?.id;
  // The owner, or the family member who posted it on a shared account or card.
  const own = Boolean(me) && item.userId === me;
  const mayChange = own || (Boolean(me) && item.createdById === me);
  const opening = item.type === "OPENING_BALANCE";
  const payment = isInvoicePayment(item);
  const draft = draftFromTransaction(item, mayChange);
  const locked = Boolean(draft?.locked);
  const account = accounts.data?.find((entry) => entry.id === item.accountId);
  const cancelled = isCancelled(item);
  const other = item.counterpart?.name ?? t.outside;
  const transfer = item.type === "TRANSFER" && !payment;
  const rows: [string, string | null | undefined][] = [
    [t.from, transfer ? (isMoneyIn(item) ? other : item.account?.name) : null],
    [t.to, transfer ? (isMoneyIn(item) ? item.account?.name : other) : null],
    [t.where, transfer ? null : (item.creditCard?.name ?? item.account?.name)],
    [t.category, item.category?.name],
    [
      item.installment ? t.purchaseDate : t.date,
      formatDate(item.installment?.purchaseDate ?? item.transactionDate),
    ],
    [
      t.status,
      cancelled
        ? t.cancelled
        : opening || item.installment
          ? null
          : item.status === "PENDING"
            ? t.pending
            : t.paid,
    ],
    [
      t.installments,
      item.installment
        ? t.installmentsOf(
            item.installment.installmentCount,
            formatCurrency(item.installment.totalAmount),
          )
        : null,
    ],
    [t.owner, own ? null : item.user?.name],
  ];
  const warning = warningFor(item, draft);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={common.back}
          hitSlop={spacing.sm}
          onPress={backToList}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t.details}
        </Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {kindLabel(item)}
          </Text>
          <Text style={[styles.description, { color: colors.text }]}>{item.description}</Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[
              styles.amount,
              {
                color: cancelled
                  ? colors.textMuted
                  : isMoneyIn(item)
                    ? colors.success
                    : colors.danger,
                textDecorationLine: cancelled ? "line-through" : "none",
              },
            ]}
          >
            {signedAmount(item)}
          </Text>
          {rows.map(([label, value]) =>
            value ? (
              <View key={label} style={styles.row}>
                <Text style={{ color: colors.textMuted, fontSize: typography.label }}>{label}</Text>
                <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
              </View>
            ) : null,
          )}
        </View>
        {opening ? (
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>{t.openingHint}</Text>
        ) : null}
        {locked && mayChange ? (
          <Text style={{ color: colors.warning, fontWeight: "700", fontSize: typography.label }}>
            {t.locked}
          </Text>
        ) : null}
        <ErrorText error={duplicate.error ?? remove.error} />
        {opening && account ? (
          <Button label={t.editAccount} onPress={() => setEditingAccount(true)} />
        ) : null}
        {draft && mayChange && !locked && !cancelled ? (
          <Button
            label={t.edit}
            onPress={() => {
              update.reset();
              setEditing(draft);
            }}
          />
        ) : null}
        {own && !item.creditCardId && (item.type === "INCOME" || item.type === "EXPENSE") ? (
          <Button
            variant="soft"
            label={t.duplicate}
            disabled={duplicate.isPending}
            onPress={() => duplicate.mutate()}
          />
        ) : null}
        {!opening && !locked && (payment ? own : mayChange) ? (
          <Button
            variant="danger"
            label={payment ? t.undoPayment : t.delete}
            disabled={remove.isPending}
            onPress={() =>
              confirmAction(warning.message, () => remove.mutate(), {
                title: warning.title,
                confirmLabel: warning.confirmLabel,
              })
            }
          />
        ) : null}
      </ScrollView>
      <EditSheet
        draft={editing}
        visible={Boolean(editing)}
        title={t.edit}
        categories={categories.data ?? []}
        paymentLabel={item.creditCard?.name ?? item.account?.name}
        busy={update.isPending}
        error={update.error?.message ?? null}
        onClose={() => setEditing(null)}
        onSave={(next) => update.mutate(next)}
        onDelete={null}
      />
      <CreateResourceSheet
        visible={editingAccount}
        kinds={ACCOUNT_KINDS}
        editing={account ? { kind: "account", account } : undefined}
        onClose={() => setEditingAccount(false)}
      />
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
  title: { fontSize: typography.title, fontWeight: "800" },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    width: "100%",
    maxWidth: layout.formMaxWidth,
    alignSelf: "center",
  },
  card: {
    padding: spacing.xl,
    borderWidth: 1,
    borderRadius: radius.xl,
    gap: spacing.sm,
  },
  description: { fontSize: typography.headline, fontWeight: "800" },
  amount: { fontSize: typography.display, fontWeight: "900" },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  value: { flex: 1, textAlign: "right", fontWeight: "700", fontSize: typography.label },
});
