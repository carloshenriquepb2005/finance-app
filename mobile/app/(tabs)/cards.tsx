import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CreateResourceSheet } from "../../src/components/create-resource-sheet";
import {
  Button,
  Card,
  Chips,
  confirmAction,
  ErrorText,
  Screen,
} from "../../src/components/ui";
import { copy } from "../../src/i18n/family";
import { api } from "../../src/services/api";
import {
  formatDate,
  useAccounts,
  useCards,
  usePostable,
  type CardDetail,
  type CardItem,
} from "../../src/services/family";
import { invalidateFinance } from "../../src/services/finance";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { common } from "../../src/i18n/common";
import { statement } from "../../src/i18n/statement";
import { spacing } from "../../src/theme/tokens";
import { backFromTab } from "../../src/utils/navigation";
import { useTabBack } from "../../src/utils/use-back";
import { formatCurrency } from "../../src/utils/currency";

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

export default function CardsScreen() {
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CardItem>();
  useTabBack("cards");
  const mine = useCards("mine");
  // Own cards (shared or not) plus the ones family members shared with me.
  const postable = usePostable();
  const ownIds = new Set((mine.data ?? []).map((card) => card.id));
  const cards: CardItem[] = postable.cards;
  return (
    <Screen title={t.title} onBack={() => backFromTab("cards")}>
      <ErrorText error={mine.error} />
      {mine.isLoading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: colors.textMuted }}>{common.loadingMessages.cards}</Text>
        </View>
      ) : null}
      {mine.data && !cards.length ? (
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
              {!ownIds.has(card.id) && (card.sharedBy ?? card.user?.name)
                ? ` · ${t.owner} ${card.sharedBy ?? card.user?.name}`
                : ""}
            </Text>
          </Pressable>
          {open === card.id ? (
            <Details id={card.id} own={ownIds.has(card.id)} />
          ) : null}
          {ownIds.has(card.id) ? (
            <Button
              variant="soft"
              label={statement.editCard}
              onPress={() => {
                setEditing(card);
                setSheetOpen(true);
              }}
            />
          ) : null}
        </Card>
      ))}
      <Button
        label={t.add}
        onPress={() => {
          setEditing(undefined);
          setSheetOpen(true);
        }}
      />
      <CreateResourceSheet
        visible={sheetOpen}
        kinds={["CARD"]}
        editing={editing ? { kind: "card", card: editing } : undefined}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}
