import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryPicker } from "../src/components/category-picker";
import { DateField } from "../src/components/date-field";
import { MoneyInput } from "../src/components/money-input";
import { PaymentPicker } from "../src/components/payment-picker";
import { Segmented } from "../src/components/segmented";
import { Stepper } from "../src/components/stepper";
import { useToast } from "../src/components/toast";
import { Button, DescriptionField, ErrorText } from "../src/components/ui";
import { common } from "../src/i18n/common";
import { entry } from "../src/i18n/entry";
import { api } from "../src/services/api";
import { useAccounts, useCategories, usePostable } from "../src/services/family";
import { cancelPaymentReminder, schedulePaymentReminder } from "../src/services/reminders";
import {
  invalidateFinance,
  isSavingsAccount,
  loadLastPayment,
  rememberCategory,
  rememberPayment,
  useCreateSavings,
  type PaymentChoice,
} from "../src/services/finance";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { layout, spacing, touch, typography } from "../src/theme/tokens";
import { isRealDate, localDate } from "../src/utils/date";
import { goBackOr } from "../src/utils/navigation";

type Kind = "EXPENSE" | "INCOME" | "SAVING";
const isKind = (value: unknown): value is Kind =>
  value === "EXPENSE" || value === "INCOME" || value === "SAVING";

type Undo = () => Promise<unknown>;

export default function AddScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<Kind>(
    isKind(params.kind) ? params.kind : "EXPENSE",
  );
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>();
  const [date, setDate] = useState(localDate());
  const [paid, setPaid] = useState<"PAID" | "PENDING">("PAID");
  const [payment, setPayment] = useState<PaymentChoice | null>(null);
  const [installments, setInstallments] = useState(1);
  const [savingTo, setSavingTo] = useState<string>();
  /** "Vou pagar": the day the person plans to pay (and gets reminded). */
  const [payOn, setPayOn] = useState(localDate());
  const accounts = useAccounts("mine");
  const postable = usePostable();
  const categories = useCategories();
  const createSavings = useCreateSavings((account) => {
    setSavingTo(account.id);
    toast(entry.savingsCreated);
  });

  const ownAccounts = useMemo(() => accounts.data ?? [], [accounts.data]);
  // Own accounts and cards plus the ones the family shared with this person.
  const accountList = postable.accounts;
  const cardList = postable.cards;
  const savingsAccounts = ownAccounts.filter(isSavingsAccount);
  const spendAccounts = ownAccounts.filter((item) => !isSavingsAccount(item));
  const available = kind === "SAVING" ? spendAccounts : accountList;
  const typed = (categories.data ?? []).filter(
    (item) => item.type === (kind === "INCOME" ? "INCOME" : "EXPENSE"),
  );

  // Starts on the way the person paid last time, or on the first account.
  useEffect(() => {
    if (payment || !accountList.length) return;
    void loadLastPayment().then((last) => {
      const valid =
        last &&
        (last.kind === "account"
          ? available.some((item) => item.id === last.id)
          : cardList.some((item) => item.id === last.id));
      setPayment(
        valid ? last : { kind: "account", id: available[0]?.id ?? "" },
      );
    });
  }, [accountList, available, cardList, payment]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pick a default once the data arrives
    if (!savingTo && savingsAccounts[0]) setSavingTo(savingsAccounts[0].id);
  }, [savingTo, savingsAccounts]);

  const useCard = kind === "EXPENSE" && payment?.kind === "card";
  const pending = kind !== "SAVING" && !useCard && paid === "PENDING";
  const validDate = isRealDate(date) && (!pending || isRealDate(payOn));
  const numeric = Number(amount) > 0;
  const valid =
    numeric &&
    validDate &&
    (kind === "SAVING"
      ? Boolean(payment?.kind === "account" && payment.id && savingTo)
      : description.trim().length >= 2 &&
        Boolean(payment?.id) &&
        (!useCard || Boolean(categoryId)));

  const save = useMutation({
    mutationFn: async (): Promise<Undo> => {
      if (demoMode) return () => Promise.resolve();
      if (kind === "SAVING") {
        const result = await api<{ id: string }>("/transfers", {
          method: "POST",
          body: JSON.stringify({
            sourceAccountId: payment?.id,
            destinationAccountId: savingTo,
            amount,
            description: description.trim() || entry.savingsName,
            transactionDate: date,
          }),
        });
        return () => api(`/transfers/${result.id}`, { method: "DELETE" });
      }
      if (useCard && payment) {
        const result = await api<{ id: string }>(
          `/credit-cards/${payment.id}/purchases`,
          {
            method: "POST",
            body: JSON.stringify({
              categoryId,
              description: description.trim(),
              totalAmount: amount,
              installmentCount: installments,
              purchaseDate: date,
            }),
          },
        );
        return () =>
          api(`/credit-cards/purchases/${result.id}`, { method: "DELETE" });
      }
      const result = await api<{ id: string }>("/transactions", {
        method: "POST",
        body: JSON.stringify({
          accountId: payment?.id,
          categoryId,
          type: kind,
          amount,
          description: description.trim(),
          transactionDate: date,
          status: paid,
          dueDate: paid === "PENDING" ? payOn : undefined,
        }),
      });
      if (paid === "PENDING")
        void schedulePaymentReminder({
          id: result.id,
          description: description.trim(),
          amount,
          payOn,
        });
      return () =>
        api(`/transactions/${result.id}`, { method: "DELETE" }).then(() =>
          cancelPaymentReminder(result.id),
        );
    },
  });

  const submit = (another: boolean) =>
    save.mutate(undefined, {
      onSuccess: async (undo) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (payment) rememberPayment(payment);
        if (categoryId) void rememberCategory(categoryId);
        await invalidateFinance(client);
        toast(entry.saved[kind], {
          actionLabel: common.undo,
          onAction: () => {
            void undo()
              .then(() => invalidateFinance(client))
              .catch(() => toast(common.genericError));
          },
        });
        if (another) {
          setAmount("");
          setDescription("");
          setInstallments(1);
        } else goBackOr("/(tabs)");
      },
    });

  const noAccount = !postable.isLoading && !accountList.length;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={entry.closeForm}
            hitSlop={spacing.sm}
            onPress={() => goBackOr("/(tabs)")}
            style={[
              styles.close,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={[styles.headerTitle, { color: colors.text }]}
          >
            {entry.titles[kind]}
          </Text>
          <View style={{ width: touch.min }} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Segmented
            label={entry.titles[kind]}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setCategoryId(undefined);
              if (next !== "EXPENSE" && payment?.kind === "card")
                setPayment(null);
            }}
            options={[
              { value: "EXPENSE", label: "Gasto", tone: "danger" },
              { value: "INCOME", label: "Entrada", tone: "success" },
              { value: "SAVING", label: "Guardei" },
            ]}
          />
          {noAccount ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ color: colors.text, fontSize: typography.body }}>
                {entry.needAccount}
              </Text>
              <Button
                label={entry.createAccount}
                onPress={() =>
                  router.replace({
                    pathname: "/settings/[section]",
                    params: { section: "account" },
                  })
                }
              />
            </View>
          ) : null}
          <MoneyInput
            label={entry.amount}
            value={amount}
            onChange={setAmount}
            autoFocus
          />
          <DescriptionField
            label={kind === "SAVING" ? entry.descriptionPlaceholder.SAVING : entry.description}
            value={description}
            onChangeText={setDescription}
            placeholder={entry.descriptionPlaceholder[kind]}
          />
          {kind === "SAVING" ? (
            <>
              <PaymentPicker
                label={entry.savingFrom}
                accounts={spendAccounts}
                cards={[]}
                allowCards={false}
                value={payment}
                onChange={setPayment}
              />
              {savingsAccounts.length ? (
                <PaymentPicker
                  label={entry.savingTo}
                  accounts={savingsAccounts}
                  cards={[]}
                  allowCards={false}
                  value={savingTo ? { kind: "account", id: savingTo } : null}
                  onChange={(choice) => setSavingTo(choice.id)}
                />
              ) : (
                <View style={{ gap: spacing.sm }}>
                  <Text style={{ color: colors.text, fontSize: typography.body }}>
                    {entry.noSavings}
                  </Text>
                  <Button
                    variant="success"
                    label={createSavings.isPending ? entry.creatingSavings : entry.createSavings}
                    disabled={createSavings.isPending}
                    onPress={() => createSavings.mutate()}
                  />
                  <ErrorText error={createSavings.error} />
                </View>
              )}
            </>
          ) : (
            <>
              <PaymentPicker
                label={kind === "EXPENSE" ? entry.howPaid : entry.howReceived}
                accounts={accountList}
                cards={cardList}
                allowCards={kind === "EXPENSE"}
                value={payment}
                onChange={setPayment}
              />
              {useCard ? (
                <View style={{ gap: spacing.xs }}>
                  <Text style={[styles.label, { color: colors.text }]}>
                    {entry.installments}{" "}
                    <Text style={{ color: colors.textMuted, fontWeight: "600" }}>
                      ({entry.installmentsHint})
                    </Text>
                  </Text>
                  <Stepper
                    label={entry.installments}
                    value={installments}
                    onChange={setInstallments}
                    format={entry.installmentsOf}
                  />
                  <Text style={{ color: colors.textMuted, fontSize: typography.caption }}>
                    {entry.cardPurchaseHint}
                  </Text>
                </View>
              ) : null}
              <CategoryPicker
                categories={typed}
                value={categoryId}
                onChange={setCategoryId}
              />
            </>
          )}
          <DateField value={date} onChange={setDate} />
          {kind !== "SAVING" && !useCard ? (
            <Segmented
              label={entry.status}
              value={paid}
              onChange={setPaid}
              options={[
                { value: "PAID", label: common.paid },
                { value: "PENDING", label: common.pending },
              ]}
            />
          ) : null}
          {pending ? (
            <DateField
              mode="future"
              label={entry.payOn}
              hint={entry.payOnHint}
              value={payOn}
              onChange={setPayOn}
            />
          ) : null}
          <ErrorText error={save.error} />
        </ScrollView>
        <View
          style={[
            styles.footer,
            { borderTopColor: colors.border, backgroundColor: colors.background },
          ]}
        >
          <View style={styles.footerInner}>
            <Button
              label={save.isPending ? common.saving : entry.save[kind]}
              disabled={!valid || save.isPending}
              onPress={() => submit(false)}
            />
            <Button
              variant="soft"
              label={entry.another}
              disabled={!valid || save.isPending}
              onPress={() => submit(true)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  close: {
    width: touch.min,
    height: touch.min,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontWeight: "800", fontSize: typography.title },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
    width: "100%",
    maxWidth: layout.formMaxWidth,
    alignSelf: "center",
  },
  label: { fontWeight: "700", fontSize: typography.label },
  footer: { borderTopWidth: 1, padding: spacing.lg },
  footerInner: {
    gap: spacing.sm,
    width: "100%",
    maxWidth: layout.formMaxWidth,
    alignSelf: "center",
  },
});
