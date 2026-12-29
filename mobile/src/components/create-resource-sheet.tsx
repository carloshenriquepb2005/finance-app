import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { common } from "../i18n/common";
import { resources as t } from "../i18n/resources";
import { settings } from "../i18n/settings";
import type { AccountItem, CardItem } from "../services/family";
import {
  isSavingsAccount,
  useCreateAccount,
  useCreateCard,
  useUpdateAccount,
  useUpdateCard,
  type NewAccountType,
  type PaymentChoice,
} from "../services/finance";
import { demoMode } from "../services/supabase";
import { useTheme } from "../theme/theme-provider";
import { spacing, touch, typography } from "../theme/tokens";
import {
  balanceAfterOpening,
  formatCurrency,
  isNegativeMoney,
  parseMoneyInput,
  withSign,
} from "../utils/currency";
import { BottomSheet } from "./bottom-sheet";
import { MoneyInput } from "./money-input";
import { useToast } from "./toast";
import { Button, Chips, ErrorText, Field, ToggleRow } from "./ui";

export type ResourceKind = NewAccountType | "CARD";
export const ACCOUNT_KINDS: ResourceKind[] = ["CHECKING", "SAVINGS", "INVESTMENT", "CASH"];
export const SAVINGS_KINDS: ResourceKind[] = ["SAVINGS", "INVESTMENT"];
/** Accounts money is spent from (not savings). */
export const SPEND_KINDS: ResourceKind[] = ["CHECKING", "CASH"];
export const ALL_KINDS: ResourceKind[] = [...ACCOUNT_KINDS, "CARD"];

/** What is being edited; without it the sheet creates something new. */
export type ResourceEdit =
  | { kind: "account"; account: AccountItem }
  | { kind: "card"; card: CardItem };

const validDay = (value: string) =>
  /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 31;

/** "1000" or "1000.5" from the API -> "1000.00", without the sign. */
const plainMoney = (value: string | undefined) => parseMoneyInput(value ?? "");

type Form = {
  /** An account type, or "CARD". */
  kind: string;
  name: string;
  institution: string;
  balance: string;
  /** The money field has no minus sign: the switch keeps it. */
  overdrawn: boolean;
  last4: string;
  limit: string;
  closing: string;
  due: string;
};

function initialForm(kind: ResourceKind, editing?: ResourceEdit): Form {
  const account = editing?.kind === "account" ? editing.account : undefined;
  const card = editing?.kind === "card" ? editing.card : undefined;
  return {
    kind: card ? "CARD" : (account?.type ?? kind),
    name: account?.name ?? card?.name ?? "",
    institution: account?.institution ?? "",
    balance: plainMoney(account?.initialBalance),
    overdrawn: isNegativeMoney(account?.initialBalance),
    last4: card?.lastFourDigits ?? "",
    limit: plainMoney(card?.limit),
    closing: card ? String(card.closingDay) : "",
    due: card ? String(card.dueDay) : "",
  };
}

/**
 * The one place to create or edit an account (checking, savings, investment,
 * cash) or a credit card. Used from the accounts and cards screens, from the
 * statement and from the "+" next to every account/card picker.
 */
export function CreateResourceSheet({
  visible,
  kinds,
  initialKind,
  editing,
  onClose,
  onCreated,
}: {
  visible: boolean;
  kinds: ResourceKind[];
  initialKind?: ResourceKind;
  editing?: ResourceEdit;
  onClose: () => void;
  onCreated?: (choice: PaymentChoice, name: string) => void;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const createAccount = useCreateAccount();
  const createCard = useCreateCard();
  const updateAccount = useUpdateAccount();
  const updateCard = useUpdateCard();
  const mutations = [createAccount, createCard, updateAccount, updateCard];
  const startKind =
    initialKind && kinds.includes(initialKind) ? initialKind : (kinds[0] ?? "CHECKING");
  const [form, setForm] = useState<Form>(() => initialForm(startKind, editing));
  const [problem, setProblem] = useState<string | null>(null);
  // Opening again starts clean, on what the caller asked for.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setForm(initialForm(startKind, editing));
      setProblem(null);
      for (const mutation of mutations) mutation.reset();
    }
  }
  const patch = (next: Partial<Form>) => setForm((current) => ({ ...current, ...next }));

  const card = form.kind === "CARD";
  const account = editing?.kind === "account" ? editing.account : undefined;
  const busy = mutations.some((mutation) => mutation.isPending);
  const title = editing
    ? card
      ? t.editCard
      : t.editAccount
    : kinds.length === 1 && card
      ? t.titleCard
      : kinds.includes("CARD")
        ? t.title
        : t.titleAccount;
  // Accounts created elsewhere may have a type the app does not offer.
  const options: string[] = editing
    ? card
      ? []
      : [...new Set([...ACCOUNT_KINDS, account?.type ?? form.kind])]
    : kinds;
  const kindName = (value: string) =>
    t.kinds[value as ResourceKind] ?? settings.accountTypes[value] ?? value;
  // Only an account with overdraft goes below zero.
  const canOverdraw = !card && (!isSavingsAccount({ type: form.kind }) || form.overdrawn);
  const balance = withSign(form.balance, canOverdraw && form.overdrawn);
  const typeChanged =
    account !== undefined &&
    isSavingsAccount(account) !== isSavingsAccount({ type: form.kind });

  const finish = (choice: PaymentChoice, name: string) => {
    toast(editing ? t.updated(name) : onCreated ? t.created(name) : t.createdPlain(name));
    if (!editing) onCreated?.(choice, name);
    onClose();
  };

  const submit = () => {
    const name = form.name.trim();
    if (name.length < 2) return setProblem(t.invalidName);
    if (card) {
      if (!(Number(form.limit) > 0) || !validDay(form.closing) || !validDay(form.due))
        return setProblem(t.invalidCard);
      setProblem(null);
      const input = {
        name,
        lastFourDigits: form.last4,
        limit: form.limit,
        closingDay: Number(form.closing),
        dueDay: Number(form.due),
      };
      const onSuccess = (saved: { id: string; name: string }) =>
        finish({ kind: "card", id: saved.id }, saved.name);
      if (editing?.kind === "card")
        updateCard.mutate({ id: editing.card.id, ...input }, { onSuccess });
      else createCard.mutate(input, { onSuccess });
      return;
    }
    if (!form.balance) return setProblem(t.invalidBalance);
    setProblem(null);
    const input = { name, institution: form.institution, initialBalance: balance };
    const onSuccess = (saved: { id: string; name: string }) =>
      finish({ kind: "account", id: saved.id }, saved.name);
    if (account)
      updateAccount.mutate({ id: account.id, type: form.kind, ...input }, { onSuccess });
    else
      createAccount.mutate({ type: form.kind as NewAccountType, ...input }, { onSuccess });
  };

  const becomes =
    account?.currentBalance !== undefined && form.balance
      ? balanceAfterOpening(account.currentBalance, account.initialBalance ?? "0", balance)
      : null;
  return (
    <BottomSheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <Button
          label={busy ? (editing ? common.saving : t.creating) : editing ? t.save : t.create}
          disabled={busy || demoMode}
          onPress={submit}
        />
      }
    >
      <View style={{ gap: spacing.md }}>
        {options.length > 1 ? (
          <Chips
            label={editing ? t.typeLabel : t.kindLabel}
            options={options.map((value) => ({ value, label: kindName(value) }))}
            selected={[form.kind]}
            onToggle={(kind) => patch({ kind })}
          />
        ) : null}
        {typeChanged ? (
          <Text style={[styles.hint, { color: colors.warning, fontWeight: "700" }]}>
            {t.typeChangeWarning}
          </Text>
        ) : null}
        <Field
          label={t.name}
          value={form.name}
          onChangeText={(name) => patch({ name })}
          placeholder={t.namePlaceholder[form.kind as ResourceKind] ?? t.namePlaceholder.CHECKING}
          maxLength={80}
          autoFocus={!editing}
        />
        {card ? (
          <>
            <Field
              label={t.last4}
              value={form.last4}
              onChangeText={(text) => patch({ last4: text.replace(/\D/g, "") })}
              keyboardType="number-pad"
              maxLength={4}
            />
            <MoneyInput
              size="normal"
              label={t.limit}
              value={form.limit}
              onChange={(limit) => patch({ limit })}
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t.closingDay}
                  value={form.closing}
                  onChangeText={(text) => patch({ closing: text.replace(/\D/g, "") })}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t.dueDay}
                  value={form.due}
                  onChangeText={(text) => patch({ due: text.replace(/\D/g, "") })}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
            </View>
            {editing ? (
              <Text style={[styles.hint, { color: colors.textMuted }]}>{t.cardDatesHint}</Text>
            ) : null}
          </>
        ) : (
          <>
            {editing ? (
              <Field
                label={t.institution}
                value={form.institution}
                onChangeText={(institution) => patch({ institution })}
                placeholder={t.institutionPlaceholder}
                maxLength={100}
              />
            ) : null}
            <MoneyInput
              size="normal"
              label={editing ? t.initialBalanceEdit : t.initialBalance}
              value={form.balance}
              onChange={(next) => patch({ balance: next })}
            />
            {editing ? (
              <Text style={[styles.hint, { color: colors.textMuted }]}>
                {t.initialBalanceEditHint}
              </Text>
            ) : null}
            {form.balance ? null : (
              <Button
                variant="soft"
                label={t.isZero}
                onPress={() => patch({ balance: "0.00", overdrawn: false })}
              />
            )}
            {canOverdraw ? (
              <ToggleRow
                label={t.overdrawn}
                value={form.overdrawn}
                onChange={(overdrawn) => patch({ overdrawn })}
              />
            ) : null}
            {becomes ? (
              <View style={styles.row}>
                <Text style={{ color: colors.textMuted, flex: 1, fontSize: typography.body }}>
                  {t.currentBecomes}
                </Text>
                <Text
                  style={{
                    color: isNegativeMoney(becomes) ? colors.danger : colors.text,
                    fontWeight: "800",
                    fontSize: typography.body,
                  }}
                >
                  {formatCurrency(becomes)}
                </Text>
              </View>
            ) : null}
          </>
        )}
        <ErrorText
          error={problem ?? mutations.find((mutation) => mutation.error)?.error ?? null}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: typography.label },
  row: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
});
