import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryPicker } from "../src/components/category-picker";
import { DateField } from "../src/components/date-field";
import { FormScroll } from "../src/components/keyboard";
import { MoneyInput } from "../src/components/money-input";
import { PaymentPicker } from "../src/components/payment-picker";
import { Segmented } from "../src/components/segmented";
import { Stepper } from "../src/components/stepper";
import { useToast } from "../src/components/toast";
import { Button, DescriptionField, ErrorText, ToggleRow } from "../src/components/ui";
import {
  ACCOUNT_KINDS,
  SAVINGS_KINDS,
  SPEND_KINDS,
} from "../src/components/create-resource-sheet";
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
  type PaymentChoice,
} from "../src/services/finance";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { layout, spacing, touch, typography } from "../src/theme/tokens";
import { isRealDate, localDate } from "../src/utils/date";
import { goBackOr } from "../src/utils/navigation";

type Kind = "EXPENSE" | "INCOME" | "SAVING" | "TRANSFER";
const KINDS: Kind[] = ["EXPENSE", "INCOME", "SAVING", "TRANSFER"];
const isKind = (value: unknown): value is Kind => KINDS.includes(value as Kind);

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
  /** Off until the person says the money left one of their accounts. */
  const [savingHasSource, setSavingHasSource] = useState(false);
  const [source, setSource] = useState<string>();
  const [transferTo, setTransferTo] = useState<string>();
  /** "Vou pagar": the day the person plans to pay (and gets reminded). */
  const [payOn, setPayOn] = useState(localDate());
  const accounts = useAccounts("mine");
  const postable = usePostable();
  const categories = useCategories();

  const ownAccounts = useMemo(() => accounts.data ?? [], [accounts.data]);
  // Own accounts and cards plus the ones the family shared with this person.
  const accountList = postable.accounts;
  const cardList = postable.cards;
  const savingsAccounts = ownAccounts.filter(isSavingsAccount);
  const spendAccounts = ownAccounts.filter((item) => !isSavingsAccount(item));
  /** Money that only changes account: nothing is earned or spent. */
  const moves = kind === "SAVING" || kind === "TRANSFER";
  const targets = ownAccounts.filter((item) => item.id !== source);
  const target = targets.find((item) => item.id === transferTo);
  const sourceAccount = ownAccounts.find((item) => item.id === source);
  const becomesSaving = Boolean(
    target && isSavingsAccount(target) && sourceAccount && !isSavingsAccount(sourceAccount),
  );
  const typed = (categories.data ?? []).filter(
    (item) => item.type === (kind === "INCOME" ? "INCOME" : "EXPENSE"),
  );

  // Starts on the way the person paid last time, or on the first account.
  useEffect(() => {
    if (payment || moves || !accountList.length) return;
    void loadLastPayment().then((last) => {
      const valid =
        last &&
        (last.kind === "account"
          ? accountList.some((item) => item.id === last.id)
          : kind === "EXPENSE" && cardList.some((item) => item.id === last.id));
      setPayment(
        valid ? last : { kind: "account", id: accountList[0]?.id ?? "" },
      );
    });
  }, [accountList, cardList, kind, moves, payment]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pick a default once the data arrives
    if (!savingTo && savingsAccounts[0]) setSavingTo(savingsAccounts[0].id);
  }, [savingTo, savingsAccounts]);

  const useCard = kind === "EXPENSE" && payment?.kind === "card";
  const pending = !moves && !useCard && paid === "PENDING";
  const validDate = isRealDate(date) && (!pending || isRealDate(payOn));
  const numeric = Number(amount) > 0;
  const valid =
    numeric &&
    validDate &&
    (kind === "SAVING"
      ? Boolean(savingTo) && (!savingHasSource || Boolean(source))
      : kind === "TRANSFER"
        ? Boolean(source && target)
        : description.trim().length >= 2 &&
          Boolean(payment?.id) &&
          (!useCard || Boolean(categoryId)));

  const save = useMutation({
    mutationFn: async (): Promise<Undo> => {
      if (demoMode) return () => Promise.resolve();
      if (moves) {
        const saving = kind === "SAVING";
        const result = await api<{ id: string }>("/transfers", {
          method: "POST",
          body: JSON.stringify({
            // Without an origin the money only adds up to what was saved.
            sourceAccountId: saving && !savingHasSource ? undefined : source,
            destinationAccountId: saving ? savingTo : transferTo,
            amount,
            description:
              description.trim() || (saving ? entry.savingsName : entry.transferName),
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
        if (payment && !moves) rememberPayment(payment);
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

  const noAccount = !moves && !postable.isLoading && !accountList.length;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1 }}>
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
        <FormScroll contentContainerStyle={styles.content}>
          {kind === "TRANSFER" ? null : (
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
          )}
          {noAccount ? (
            <Text style={{ color: colors.text, fontSize: typography.body }}>
              {entry.needAccount}
            </Text>
          ) : null}
          <MoneyInput
            label={entry.amount}
            value={amount}
            onChange={setAmount}
            autoFocus
          />
          <DescriptionField
            label={moves ? entry.savingDescription : entry.description}
            value={description}
            onChangeText={setDescription}
            placeholder={entry.descriptionPlaceholder[kind]}
          />
          {kind === "SAVING" ? (
            <>
              {savingsAccounts.length ? null : (
                <Text style={{ color: colors.text, fontSize: typography.body }}>
                  {entry.noSavings}
                </Text>
              )}
              <PaymentPicker
                label={entry.savingTo}
                accounts={savingsAccounts}
                cards={[]}
                allowCards={false}
                creatable={SAVINGS_KINDS}
                value={savingTo ? { kind: "account", id: savingTo } : null}
                onChange={(choice) => setSavingTo(choice.id)}
              />
              <ToggleRow
                label={entry.savingHasSource}
                hint={entry.savingHasSourceHint}
                value={savingHasSource}
                onChange={setSavingHasSource}
              />
              {savingHasSource ? (
                <PaymentPicker
                  label={entry.savingFrom}
                  accounts={spendAccounts}
                  cards={[]}
                  allowCards={false}
                  creatable={SPEND_KINDS}
                  value={source ? { kind: "account", id: source } : null}
                  onChange={(choice) => setSource(choice.id)}
                />
              ) : null}
            </>
          ) : kind === "TRANSFER" ? (
            <>
              {accounts.data && ownAccounts.length < 2 ? (
                <Text style={{ color: colors.text, fontSize: typography.body }}>
                  {entry.needTwoAccounts}
                </Text>
              ) : null}
              <PaymentPicker
                label={entry.transferFrom}
                accounts={ownAccounts}
                cards={[]}
                allowCards={false}
                creatable={ACCOUNT_KINDS}
                value={source ? { kind: "account", id: source } : null}
                onChange={(choice) => setSource(choice.id)}
              />
              <PaymentPicker
                label={entry.transferTo}
                accounts={targets}
                cards={[]}
                allowCards={false}
                creatable={ACCOUNT_KINDS}
                value={target ? { kind: "account", id: target.id } : null}
                onChange={(choice) => setTransferTo(choice.id)}
              />
              <Text style={{ color: becomesSaving ? colors.primary : colors.textMuted, fontSize: typography.label }}>
                {becomesSaving ? entry.transferToSavings : entry.transferNeutral}
              </Text>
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
          {!moves && !useCard ? (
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
        </FormScroll>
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
      </View>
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
