import { useState } from "react";
import { View } from "react-native";
import { resources as t } from "../i18n/resources";
import {
  useCreateAccount,
  useCreateCard,
  type NewAccountType,
  type PaymentChoice,
} from "../services/finance";
import { demoMode } from "../services/supabase";
import { spacing } from "../theme/tokens";
import { BottomSheet } from "./bottom-sheet";
import { MoneyInput } from "./money-input";
import { useToast } from "./toast";
import { Button, Chips, ErrorText, Field } from "./ui";

export type ResourceKind = NewAccountType | "CARD";
export const ACCOUNT_KINDS: ResourceKind[] = ["CHECKING", "SAVINGS", "INVESTMENT", "CASH"];
export const SAVINGS_KINDS: ResourceKind[] = ["SAVINGS", "INVESTMENT"];
/** Accounts money is spent from (not savings). */
export const SPEND_KINDS: ResourceKind[] = ["CHECKING", "CASH"];
export const ALL_KINDS: ResourceKind[] = [...ACCOUNT_KINDS, "CARD"];

const validDay = (value: string) =>
  /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 31;

/**
 * The one place to create an account (checking, savings, investment, cash)
 * or a credit card, with a name the person chooses. Used from the accounts
 * and cards screens and from the "+" next to every account/card picker.
 */
export function CreateResourceSheet({
  visible,
  kinds,
  initialKind,
  onClose,
  onCreated,
}: {
  visible: boolean;
  kinds: ResourceKind[];
  initialKind?: ResourceKind;
  onClose: () => void;
  onCreated?: (choice: PaymentChoice, name: string) => void;
}) {
  const toast = useToast();
  const createAccount = useCreateAccount();
  const createCard = useCreateCard();
  const [kind, setKind] = useState<ResourceKind>(initialKind ?? kinds[0] ?? "CHECKING");
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [last4, setLast4] = useState("");
  const [limit, setLimit] = useState("");
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Opening again starts clean, on the kind the caller asked for.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setKind(initialKind && kinds.includes(initialKind) ? initialKind : (kinds[0] ?? "CHECKING"));
      setName("");
      setBalance("");
      setLast4("");
      setLimit("");
      setClosing("");
      setDue("");
      setProblem(null);
      createAccount.reset();
      createCard.reset();
    }
  }

  const card = kind === "CARD";
  const busy = createAccount.isPending || createCard.isPending;
  const title =
    kinds.length === 1 && card ? t.titleCard : kinds.includes("CARD") ? t.title : t.titleAccount;

  const finish = (choice: PaymentChoice, created: string) => {
    toast(onCreated ? t.created(created) : t.createdPlain(created));
    onCreated?.(choice, created);
    onClose();
  };

  const submit = () => {
    const clean = name.trim();
    if (clean.length < 2) return setProblem(t.invalidName);
    if (card) {
      if (!(Number(limit) > 0) || !validDay(closing) || !validDay(due))
        return setProblem(t.invalidCard);
      setProblem(null);
      createCard.mutate(
        { name: clean, lastFourDigits: last4, limit, closingDay: Number(closing), dueDay: Number(due) },
        { onSuccess: (created) => finish({ kind: "card", id: created.id }, created.name) },
      );
      return;
    }
    setProblem(null);
    createAccount.mutate(
      { name: clean, type: kind, initialBalance: balance },
      { onSuccess: (created) => finish({ kind: "account", id: created.id }, created.name) },
    );
  };

  return (
    <BottomSheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <Button
          label={busy ? t.creating : t.create}
          disabled={busy || demoMode}
          onPress={submit}
        />
      }
    >
      <View style={{ gap: spacing.md }}>
        {kinds.length > 1 ? (
          <Chips
            label={t.kindLabel}
            options={kinds.map((value) => ({ value, label: t.kinds[value] }))}
            selected={[kind]}
            onToggle={(value) => setKind(value as ResourceKind)}
          />
        ) : null}
        <Field
          label={t.name}
          value={name}
          onChangeText={setName}
          placeholder={t.namePlaceholder[kind]}
          maxLength={80}
          autoFocus
        />
        {card ? (
          <>
            <Field
              label={t.last4}
              value={last4}
              onChangeText={(text) => setLast4(text.replace(/\D/g, ""))}
              keyboardType="number-pad"
              maxLength={4}
            />
            <MoneyInput size="normal" label={t.limit} value={limit} onChange={setLimit} />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t.closingDay}
                  value={closing}
                  onChangeText={(text) => setClosing(text.replace(/\D/g, ""))}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t.dueDay}
                  value={due}
                  onChangeText={(text) => setDue(text.replace(/\D/g, ""))}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
            </View>
          </>
        ) : (
          <MoneyInput size="normal" label={t.initialBalance} value={balance} onChange={setBalance} />
        )}
        <ErrorText error={problem ?? createAccount.error ?? createCard.error} />
      </View>
    </BottomSheet>
  );
}
