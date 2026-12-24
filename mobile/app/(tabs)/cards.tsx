import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  Button,
  Card,
  Chips,
  confirmAction,
  ErrorText,
  Field,
  Screen,
} from "../../src/components/ui";
import { copy } from "../../src/i18n/family";
import { api } from "../../src/services/api";
import {
  formatDate,
  useAccounts,
  useCards,
  type CardDetail,
  type CardItem,
} from "../../src/services/family";
import { invalidateFinance } from "../../src/services/finance";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { common } from "../../src/i18n/common";
import { spacing } from "../../src/theme/tokens";
import { formatCurrency } from "../../src/utils/currency";
import { MoneyInput } from "../../src/components/money-input";

const t = copy.cards;

function Details({ id, own }: { id: string; own: boolean }) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const [paying, setPaying] = useState<string | null>(null);
  const accounts = useAccounts();
  const detail = useQuery({
    queryKey: ["credit-cards", "detail", id],
    enabled: !demoMode,
    queryFn: () => api<CardDetail>(`/credit-cards/${id}`),
  });
  const pay = useMutation({
    mutationFn: (accountId: string) =>
      api(`/credit-cards/invoices/${paying}/pay`, {
        method: "POST",
        body: JSON.stringify({ accountId }),
      }),
    onSuccess: () => {
      setPaying(null);
      void invalidateFinance(client);
    },
  });
  if (!detail.data) return <ErrorText error={detail.error} />;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.text, fontWeight: "800" }}>{t.invoices}</Text>
      {!detail.data.invoices.length ? (
        <Text style={{ color: colors.textMuted }}>{t.noInvoices}</Text>
      ) : null}
      {detail.data.invoices.map((invoice) => (
        <View key={invoice.id} style={{ gap: spacing.xs }}>
          <Text style={{ color: colors.text }}>
            {formatCurrency(invoice.total)} · {t.due}{" "}
            {formatDate(invoice.dueDate)} · {t.status[invoice.status]}
          </Text>
          {own && invoice.status !== "PAID" ? (
            paying === invoice.id ? (
              <Chips
                label={t.payWith}
                options={(accounts.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                selected={[]}
                onToggle={(accountId) => {
                  if (pay.isPending) return;
                  const account = (accounts.data ?? []).find((item) => item.id === accountId);
                  confirmAction(
                    t.payConfirm(formatCurrency(invoice.total), account?.name ?? ""),
                    () => pay.mutate(accountId),
                    { title: common.dialogs.payInvoice, confirmLabel: common.dialogs.pay, tone: "primary" },
                  );
                }}
              />
            ) : (
              <Button
                label={t.pay}
                variant="soft"
                onPress={() => setPaying(invoice.id)}
              />
            )
          ) : null}
        </View>
      ))}
      <ErrorText error={pay.error} />
      <Text style={{ color: colors.text, fontWeight: "800" }}>
        {t.purchases}
      </Text>
      {!detail.data.installments.length ? (
        <Text style={{ color: colors.textMuted }}>{t.noPurchases}</Text>
      ) : null}
      {detail.data.installments.map((purchase) => (
        <Text key={purchase.id} style={{ color: colors.textMuted }}>
          {formatDate(purchase.purchaseDate)} · {purchase.description} ·{" "}
          {formatCurrency(purchase.totalAmount)}
          {purchase.installmentCount > 1 ? ` (${purchase.installmentCount}x)` : ""}
        </Text>
      ))}
    </View>
  );
}

function NewCard() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [last4, setLast4] = useState("");
  const [limit, setLimit] = useState("");
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api("/credit-cards", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          lastFourDigits: last4 || undefined,
          limit,
          closingDay: Number(closing),
          dueDay: Number(due),
        }),
      }),
    onSuccess: () => {
      setName("");
      setLast4("");
      setLimit("");
      setClosing("");
      setDue("");
      return client.invalidateQueries({ queryKey: ["credit-cards"] });
    },
  });
  const validDay = (value: string) =>
    /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 31;
  const submit = () => {
    if (
      name.trim().length < 2 ||
      !(Number(limit) > 0) ||
      !validDay(closing) ||
      !validDay(due)
    )
      return setProblem(t.invalid);
    setProblem(null);
    create.mutate();
  };
  return (
    <Card>
      <Field value={name} onChangeText={setName} placeholder={t.name} />
      <Field
        value={last4}
        onChangeText={setLast4}
        placeholder={t.last4}
        keyboardType="number-pad"
        maxLength={4}
      />
      <MoneyInput size="normal" label={t.limit} value={limit} onChange={setLimit} />
      <Field
        label={t.closingDay}
        value={closing}
        onChangeText={setClosing}
        keyboardType="number-pad"
        maxLength={2}
      />
      <Field
        label={t.dueDay}
        value={due}
        onChangeText={setDue}
        keyboardType="number-pad"
        maxLength={2}
      />
      <ErrorText error={problem ?? create.error} />
      <Button
        label={t.add}
        disabled={create.isPending || demoMode}
        onPress={submit}
      />
    </Card>
  );
}

export default function CardsScreen() {
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const mine = useCards("mine");
  const visible = useCards("family");
  const ownIds = new Set((mine.data ?? []).map((card) => card.id));
  const cards: CardItem[] = visible.data ?? [];
  return (
    <Screen title={t.title} back="/(tabs)/profile">
      <ErrorText error={visible.error} />
      {visible.data && !cards.length ? (
        <Text style={{ color: colors.textMuted }}>{t.empty}</Text>
      ) : null}
      {cards.map((card) => (
        <Card key={card.id}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === card.id }}
            onPress={() => setOpen(open === card.id ? null : card.id)}
          >
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
              {card.name}
              {card.lastFourDigits ? ` •••• ${card.lastFourDigits}` : ""}
            </Text>
            <Text style={{ color: colors.textMuted, marginTop: spacing.xxs }}>
              {t.limit} {formatCurrency(card.limit)}
              {card.user && !ownIds.has(card.id)
                ? ` · ${t.owner} ${card.user.name}`
                : ""}
            </Text>
          </Pressable>
          {open === card.id ? (
            <Details id={card.id} own={ownIds.has(card.id)} />
          ) : null}
        </Card>
      ))}
      {adding ? (
        <NewCard />
      ) : (
        <Button label={t.add} variant="soft" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
