import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ACCOUNT_KINDS, CreateResourceSheet } from "../src/components/create-resource-sheet";
import { useToast } from "../src/components/toast";
import { Button, confirmAction, ErrorText, Screen } from "../src/components/ui";
import { common } from "../src/i18n/common";
import { settings as t } from "../src/i18n/settings";
import { api } from "../src/services/api";
import { useAccounts, type AccountItem } from "../src/services/family";
import { invalidateFinance, isSavingsAccount } from "../src/services/finance";
import { useTheme } from "../src/theme/theme-provider";
import { radius, spacing, touch, typography } from "../src/theme/tokens";
import { formatCurrency, isNegativeMoney } from "../src/utils/currency";

/** "Contas do banco": see, create, edit and deactivate accounts. */
export default function AccountsScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts("mine");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AccountItem>();
  const deactivate = useMutation({
    mutationFn: (id: string) => api(`/accounts/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await invalidateFinance(client);
      toast(t.deactivated);
    },
  });
  const show = (account?: AccountItem) => {
    setEditing(account);
    setOpen(true);
  };
  return (
    <Screen title={t.bankAccounts} back="/(tabs)/profile">
      <ErrorText error={accounts.error ?? deactivate.error} />
      {accounts.isLoading ? (
        <View style={styles.row}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: colors.textMuted }}>{common.loadingMessages.accounts}</Text>
        </View>
      ) : null}
      {accounts.data ? (
        <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
          {accounts.data.length ? t.bankAccountsHint : t.noAccounts}
        </Text>
      ) : null}
      {(accounts.data ?? []).map((account) => (
        <View
          key={account.id}
          style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityHint={t.editAccountHint}
            onPress={() => show(account)}
            style={[styles.row, { flex: 1 }]}
          >
            <Ionicons
              name={isSavingsAccount(account) ? "cash-outline" : "wallet-outline"}
              size={22}
              color={colors.primary}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: typography.body }}>
                {account.name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
                {[t.accountTypes[account.type ?? ""] ?? account.type, account.institution]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Text
                style={{
                  color: isNegativeMoney(account.currentBalance) ? colors.danger : colors.text,
                  fontWeight: "800",
                  fontSize: typography.body,
                }}
              >
                {formatCurrency(account.currentBalance ?? "0")}
              </Text>
            </View>
            <Ionicons name="create-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.deactivate(account.name)}
            disabled={deactivate.isPending}
            onPress={() =>
              confirmAction(
                common.dialogs.deactivateAccountBody,
                () => deactivate.mutate(account.id),
                {
                  title: common.dialogs.deactivateAccount,
                  confirmLabel: common.dialogs.deactivate,
                },
              )
            }
            style={styles.remove}
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        </View>
      ))}
      <Button label={t.addAccount} onPress={() => show()} />
      <CreateResourceSheet
        visible={open}
        kinds={ACCOUNT_KINDS}
        editing={editing ? { kind: "account", account: editing } : undefined}
        onClose={() => setOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
  },
  remove: {
    width: touch.min,
    height: touch.min,
    alignItems: "center",
    justifyContent: "center",
  },
});
