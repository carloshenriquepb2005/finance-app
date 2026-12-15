import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Screen,
} from "../src/components/ui";
import { demoDrafts } from "../src/constants/demo-family";
import { copy } from "../src/i18n/family";
import { api } from "../src/services/api";
import {
  localDate,
  useAccounts,
  useCards,
  useCategories,
} from "../src/services/family";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { parseCurrencyInput } from "../src/utils/currency";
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

function DraftCard({
  initial,
  onDiscard,
}: {
  initial: Draft;
  onDiscard: () => void;
}) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const t = copy.ai;
  const patch = (value: Partial<Draft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...value }));
  };
  const save = useMutation({
    mutationFn: async () => {
      if (demoMode) return;
      if (draft.creditCardId)
        await api(`/credit-cards/${draft.creditCardId}/purchases`, {
          method: "POST",
          body: JSON.stringify({
            categoryId: draft.categoryId,
            description: draft.description.trim(),
            totalAmount: draft.amount,
            installmentCount: draft.installments,
            purchaseDate: draft.date,
          }),
        });
      else
        await api("/transactions", {
          method: "POST",
          body: JSON.stringify({
            accountId: draft.accountId,
            categoryId: draft.categoryId ?? undefined,
            type: draft.type,
            amount: draft.amount,
            description: draft.description.trim(),
            transactionDate: draft.date,
          }),
        });
      if (draft.categoryId && draft.categoryId !== draft.suggestedCategoryId)
        // Learning is best effort: the transaction above is already saved.
        await api("/ai/rules", {
          method: "POST",
          body: JSON.stringify({
            description: draft.description.trim(),
            categoryId: draft.categoryId,
          }),
        }).catch(() => undefined);
    },
    onSuccess: () => {
      for (const key of [
        "dashboard",
        "transactions",
        "credit-cards",
        "accounts",
      ])
        void client.invalidateQueries({ queryKey: [key] });
    },
  });
  const confirm = () => {
    if (
      draft.description.trim().length < 2 ||
      !(Number(draft.amount) > 0) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)
    )
      return setProblem(t.needFields);
    if (!draft.accountId && !draft.creditCardId)
      return setProblem(t.needTarget);
    if (draft.creditCardId && !draft.categoryId)
      return setProblem(t.needCategory);
    save.mutate();
  };

  if (save.isSuccess)
    return (
      <Card>
        <Text style={{ color: colors.success, fontWeight: "800" }}>
          {t.saved}: {draft.description}
        </Text>
      </Card>
    );

  const targets = [
    ...(accounts.data ?? []).map((item) => ({
      value: `a:${item.id}`,
      label: item.name,
    })),
    ...(draft.type === "EXPENSE" ? (cards.data ?? []) : []).map((item) => ({
      value: `c:${item.id}`,
      label: `${copy.family.card} ${item.name}`,
    })),
  ];
  return (
    <Card>
      <Chips
        options={[
          { value: "EXPENSE", label: t.expense },
          { value: "INCOME", label: t.income },
        ]}
        selected={[draft.type]}
        onToggle={(value) =>
          value !== draft.type &&
          patch({
            type: value as Draft["type"],
            categoryId: null,
            creditCardId: null,
            installments: 1,
          })
        }
      />
      <Field
        label={t.description}
        value={draft.description}
        maxLength={140}
        onChangeText={(description) => patch({ description })}
      />
      <Field
        label={t.amount}
        value={draft.amount.replace(".", ",")}
        keyboardType="numeric"
        onChangeText={(value) => patch({ amount: parseCurrencyInput(value) })}
      />
      <Field
        label={t.date}
        value={draft.date}
        maxLength={10}
        onChangeText={(date) => patch({ date })}
      />
      <Chips
        label={t.category}
        options={(categories.data ?? [])
          .filter((item) => item.type === draft.type)
          .map((item) => ({ value: item.id, label: item.name }))}
        selected={[draft.categoryId]}
        onToggle={(categoryId) => patch({ categoryId })}
      />
      <Chips
        label={draft.type === "INCOME" ? t.receivedIn : t.paidWith}
        options={targets}
        selected={[
          draft.creditCardId
            ? `c:${draft.creditCardId}`
            : `a:${draft.accountId}`,
        ]}
        onToggle={(value) =>
          value.startsWith("c:")
            ? patch({ creditCardId: value.slice(2), accountId: null })
            : patch({
                accountId: value.slice(2),
                creditCardId: null,
                installments: 1,
              })
        }
      />
      {draft.creditCardId ? (
        <Field
          label={t.installments}
          value={String(draft.installments)}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(value) =>
            patch({
              installments: Math.min(48, Math.max(1, parseInt(value, 10) || 1)),
            })
          }
        />
      ) : null}
      <ErrorText error={problem ?? save.error} />
      <Button
        label={save.isPending ? t.saving : copy.common.confirm}
        disabled={save.isPending}
        onPress={confirm}
      />
      <Button
        label={t.discard}
        variant="soft"
        disabled={save.isPending}
        onPress={onDiscard}
      />
    </Card>
  );
}

export default function AiEntryScreen() {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const t = copy.ai;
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
          key: `${batch}-${index}`,
          suggestedCategoryId: item.categoryId,
        })),
      );
    },
  });
  return (
    <Screen title={t.title} back="/(tabs)">
      {drafts.length ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t.review}</Text>
          {drafts.map((draft) => (
            <DraftCard
              key={draft.key}
              initial={draft}
              onDiscard={() =>
                setDrafts((current) =>
                  current.filter((item) => item.key !== draft.key),
                )
              }
            />
          ))}
          <Button
            label={t.done}
            variant="soft"
            onPress={() => goBackOr("/(tabs)")}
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
            onPress={() => router.replace("/add")}
          />
        </>
      )}
    </Screen>
  );
}
