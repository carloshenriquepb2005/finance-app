import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { CategoryPicker } from "../src/components/category-picker";
import { DateField } from "../src/components/date-field";
import { MoneyInput } from "../src/components/money-input";
import { PaymentPicker } from "../src/components/payment-picker";
import { Stepper } from "../src/components/stepper";
import { useToast } from "../src/components/toast";
import {
  Button,
  Card,
  Chips,
  confirmAction,
  DescriptionField,
  ErrorText,
  Field,
  Screen,
} from "../src/components/ui";
import { clipDescription } from "../src/constants/limits";
import { demoDrafts } from "../src/constants/demo-family";
import { copy } from "../src/i18n/family";
import { api } from "../src/services/api";
import { useAccounts, useCards, useCategories } from "../src/services/family";
import {
  invalidateFinance,
  saveBatch,
  type BatchItem,
} from "../src/services/finance";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { common } from "../src/i18n/common";
import { parseMoneyInput } from "../src/utils/currency";
import { isRealDate, localDate } from "../src/utils/date";
import { goBackOr } from "../src/utils/navigation";

type ApiDraft = {
  type: "EXPENSE" | "INCOME";
  amount: string;
  description: string;
  date: string;
  categoryId: string | null;
  accountId: string | null;
  creditCardId: string | null;
  installments: number;
};
type Draft = ApiDraft & { key: string; suggestedCategoryId: string | null };

const t = copy.ai;

/** The first problem found in a draft, or null when it can be saved. */
function problemOf(draft: Draft): string | null {
  if (
    draft.description.trim().length < 2 ||
    !/[1-9]/.test(draft.amount) ||
    !isRealDate(draft.date)
  )
    return t.needFields;
  if (!draft.accountId && !draft.creditCardId) return t.needTarget;
  if (draft.creditCardId && !draft.categoryId) return t.needCategory;
  return null;
}

function toBatchItem(draft: Draft): BatchItem {
  if (draft.creditCardId)
    return {
      kind: "CARD_PURCHASE",
      creditCardId: draft.creditCardId,
      categoryId: draft.categoryId ?? "",
      totalAmount: draft.amount,
      installmentCount: draft.installments,
      description: draft.description.trim(),
      purchaseDate: draft.date,
    };
  return {
    kind: draft.type,
    accountId: draft.accountId ?? "",
    categoryId: draft.categoryId ?? undefined,
    amount: draft.amount,
    description: draft.description.trim(),
    transactionDate: draft.date,
    status: "PAID",
  };
}

function DraftCard({
  draft,
  index,
  error,
  onChange,
  onDiscard,
}: {
  draft: Draft;
  index: number;
  error: string | null;
  onChange: (value: Partial<Draft>) => void;
  onDiscard: () => void;
}) {
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const payment = draft.creditCardId
    ? ({ kind: "card", id: draft.creditCardId } as const)
    : draft.accountId
      ? ({ kind: "account", id: draft.accountId } as const)
      : null;
  return (
    <Card>
      <Chips
        label={t.line(index + 1)}
        options={[
          { value: "EXPENSE", label: t.expense },
          { value: "INCOME", label: t.income },
        ]}
        selected={[draft.type]}
        onToggle={(value) =>
          value !== draft.type &&
          onChange({
            type: value as Draft["type"],
            categoryId: null,
            creditCardId: null,
            installments: 1,
          })
        }
      />
      <DescriptionField
        label={t.description}
        value={draft.description}
        onChangeText={(description) => onChange({ description })}
      />
      <MoneyInput
        label={t.amount}
        size="normal"
        value={draft.amount}
        onChange={(amount) => onChange({ amount })}
      />
      <DateField
        label={t.date}
        value={draft.date}
        onChange={(date) => onChange({ date })}
      />
      <CategoryPicker
        label={t.category}
        categories={(categories.data ?? []).filter(
          (item) => item.type === draft.type,
        )}
        value={draft.categoryId ?? undefined}
        onChange={(categoryId) => onChange({ categoryId: categoryId ?? null })}
      />
      <PaymentPicker
        label={draft.type === "INCOME" ? t.receivedIn : t.paidWith}
        accounts={accounts.data ?? []}
        cards={draft.type === "EXPENSE" ? (cards.data ?? []) : []}
        allowCards={draft.type === "EXPENSE"}
        value={payment}
        onChange={(choice) =>
          choice.kind === "card"
            ? onChange({ creditCardId: choice.id, accountId: null })
            : onChange({
                accountId: choice.id,
                creditCardId: null,
                installments: 1,
              })
        }
      />
      {draft.creditCardId ? (
        <Stepper
          label={t.installments}
          value={draft.installments}
          min={1}
          max={48}
          onChange={(installments) => onChange({ installments })}
          format={(value) => `${value}x`}
        />
      ) : null}
      <ErrorText error={error} />
      <Button label={t.discard} variant="soft" onPress={onDiscard} />
    </Card>
  );
}

export default function AiEntryScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const parse = useMutation({
    mutationFn: () =>
      demoMode
        ? Promise.resolve({
            items: demoDrafts.map((item) => ({ ...item, date: localDate() })),
          })
        : api<{ items: ApiDraft[] }>("/ai/parse", {
            method: "POST",
            body: JSON.stringify({ text: text.trim(), today: localDate() }),
          }),
    onSuccess: ({ items }) => {
      const batch = Date.now();
      setDrafts(
        items.map((item, index) => ({
          ...item,
          description: clipDescription(item.description),
          // The AI may answer "80.5" or "80,50": always show two places.
          amount: parseMoneyInput(item.amount),
          key: `${batch}-${index}`,
          suggestedCategoryId: item.categoryId,
        })),
      );
    },
  });

  const patch = (key: string, value: Partial<Draft>) => {
    setProblems((current) => ({ ...current, [key]: "" }));
    setServerError(null);
    setDrafts((current) =>
      current.map((item) => (item.key === key ? { ...item, ...value } : item)),
    );
  };

  // One request, one database transaction: either every line is saved or none.
  const save = useMutation({
    mutationFn: async () => {
      await saveBatch(drafts.map(toBatchItem));
      // Learning is best effort: the lines above are already saved.
      if (!demoMode)
        await Promise.all(
          drafts
            .filter(
              (draft) =>
                draft.categoryId &&
                draft.categoryId !== draft.suggestedCategoryId,
            )
            .map((draft) =>
              api("/ai/rules", {
                method: "POST",
                body: JSON.stringify({
                  description: draft.description.trim(),
                  categoryId: draft.categoryId,
                }),
              }).catch(() => undefined),
            ),
        );
    },
    onSuccess: async () => {
      await invalidateFinance(client);
      toast(t.savedAll);
      setDrafts([]);
      goBackOr("/(tabs)");
    },
    onError: (error: Error) => setServerError(error.message),
  });

  const saveAll = () => {
    const found: Record<string, string> = {};
    for (const draft of drafts) {
      const problem = problemOf(draft);
      if (problem) found[draft.key] = problem;
    }
    setProblems(found);
    if (Object.keys(found).length === 0) save.mutate();
  };

  const finish = () =>
    drafts.length
      ? confirmAction(t.leaveConfirm, () => goBackOr("/(tabs)"), {
          title: common.dialogs.leaveUnsaved,
          confirmLabel: common.dialogs.leave,
          tone: "warning",
        })
      : goBackOr("/(tabs)");

  return (
    <Screen title={t.title} back="/(tabs)">
      {drafts.length ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t.review}</Text>
          {drafts.map((draft, index) => (
            <DraftCard
              key={draft.key}
              draft={draft}
              index={index}
              error={problems[draft.key] || null}
              onChange={(value) => patch(draft.key, value)}
              onDiscard={() =>
                setDrafts((current) =>
                  current.filter((item) => item.key !== draft.key),
                )
              }
            />
          ))}
          <ErrorText error={serverError} />
          <Button
            label={save.isPending ? t.saving : t.saveAll(drafts.length)}
            disabled={save.isPending}
            onPress={saveAll}
          />
          <Button
            label={t.done}
            variant="soft"
            disabled={save.isPending}
            onPress={finish}
          />
        </>
      ) : (
        <>
          <Text style={{ color: colors.textMuted }}>{t.hint}</Text>
          <Field
            value={text}
            onChangeText={setText}
            placeholder={t.placeholder}
            multiline
            maxLength={1000}
            autoFocus
          />
          <ErrorText error={parse.error} />
          <Button
            label={parse.isPending ? t.interpreting : t.interpret}
            disabled={parse.isPending || text.trim().length < 2}
            onPress={() => parse.mutate()}
          />
          <Button
            label={t.manual}
            variant="soft"
            onPress={() => router.replace("/new-entry")}
          />
        </>
      )}
    </Screen>
  );
}
