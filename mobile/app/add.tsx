import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../src/services/api";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { radius, spacing } from "../src/theme/tokens";
import { formatCurrency, parseCurrencyInput } from "../src/utils/currency";
import { goBackOr } from "../src/utils/navigation";

type Kind = "EXPENSE" | "INCOME";
type AccountOption = { id: string; name: string };
type CategoryOption = { id: string; name: string; type: Kind };
const demoAccounts: AccountOption[] = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Conta principal" },
];
const demoCategories: CategoryOption[] = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Alimentação",
    type: "EXPENSE",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Salário",
    type: "INCOME",
  },
];
export default function AddTransactionScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const [kind, setKind] = useState<Kind>("EXPENSE");
  const [amount, setAmount] = useState("0.00");
  const [description, setDescription] = useState("");
  const [more, setMore] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>();
  const [status, setStatus] = useState<"PAID" | "PENDING">("PAID");
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [selector, setSelector] = useState<"account" | "category" | null>(null);
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoAccounts)
        : api<AccountOption[]>("/accounts"),
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () =>
      demoMode
        ? Promise.resolve(demoCategories)
        : api<CategoryOption[]>("/categories"),
  });
  const availableCategories =
    categories.data?.filter((item) => item.type === kind) ?? [];
  const account =
    accounts.data?.find((item) => item.id === selectedAccountId) ??
    accounts.data?.[0];
  const category =
    availableCategories.find((item) => item.id === selectedCategoryId) ??
    availableCategories[0];
  const mutation = useMutation({
    mutationFn: async () => {
      if (!account)
        throw new Error("Cadastre uma conta antes de adicionar movimentações.");
      return demoMode
        ? Promise.resolve()
        : api("/transactions", {
            method: "POST",
            body: JSON.stringify({
              accountId: account.id,
              categoryId: category?.id,
              type: kind,
              amount,
              description: description.trim(),
              transactionDate,
              status,
            }),
          });
    },
    onSuccess: async () => {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await client.invalidateQueries({ queryKey: ["dashboard"] });
      await client.invalidateQueries({ queryKey: ["transactions"] });
      goBackOr("/(tabs)");
    },
  });
  const valid =
    Boolean(account) &&
    Number(amount) > 0 &&
    description.trim().length >= 2 &&
    /^\d{4}-\d{2}-\d{2}$/.test(transactionDate) &&
    !Number.isNaN(Date.parse(`${transactionDate}T12:00:00`));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            onPress={() => goBackOr("/(tabs)")}
            style={[
              styles.close,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Nova movimentação
          </Text>
          <View style={{ width: 42 }} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View
            style={[
              styles.segment,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {(["EXPENSE", "INCOME"] as Kind[]).map((value) => (
              <Pressable
                key={value}
                onPress={() => {
                  setKind(value);
                  setSelectedCategoryId(undefined);
                }}
                style={[
                  styles.segmentButton,
                  kind === value && {
                    backgroundColor:
                      value === "EXPENSE"
                        ? colors.dangerSoft
                        : colors.successSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    color:
                      kind === value
                        ? value === "EXPENSE"
                          ? colors.danger
                          : colors.success
                        : colors.textMuted,
                    fontWeight: "800",
                  }}
                >
                  {value === "EXPENSE" ? "Despesa" : "Receita"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.valueLabel, { color: colors.textMuted }]}>
            VALOR
          </Text>
          <Text style={[styles.value, { color: colors.text }]}>
            {formatCurrency(amount)}
          </Text>
          <TextInput
            accessibilityLabel="Valor"
            keyboardType="number-pad"
            value={amount === "0.00" ? "" : amount.replace(".", ",")}
            onChangeText={(value) => setAmount(parseCurrencyInput(value))}
            caretHidden
            style={styles.hiddenInput}
            autoFocus
          />
          <Text style={[styles.label, { color: colors.text }]}>Descrição</Text>
          <TextInput
            accessibilityLabel="Descrição"
            value={description}
            onChangeText={setDescription}
            maxLength={160}
            placeholder={
              kind === "EXPENSE" ? "Ex.: Supermercado" : "Ex.: Salário"
            }
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
          <Text style={[styles.label, { color: colors.text }]}>Categoria</Text>
          <Pressable
            onPress={() => setSelector("category")}
            style={[
              styles.selector,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.selectorIcon,
                {
                  backgroundColor:
                    kind === "EXPENSE" ? colors.dangerSoft : colors.successSoft,
                },
              ]}
            >
              <Ionicons
                name={kind === "EXPENSE" ? "basket-outline" : "cash-outline"}
                color={kind === "EXPENSE" ? colors.danger : colors.success}
                size={21}
              />
            </View>
            <Text style={{ flex: 1, color: colors.text, fontWeight: "600" }}>
              {category?.name ?? "Sem categoria"}
            </Text>
            <Ionicons name="chevron-forward" color={colors.textMuted} />
          </Pressable>
          <Text style={[styles.label, { color: colors.text }]}>Conta</Text>
          <Pressable
            onPress={() => setSelector("account")}
            style={[
              styles.selector,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.selectorIcon,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <Ionicons
                name="wallet-outline"
                color={colors.primary}
                size={21}
              />
            </View>
            <Text style={{ flex: 1, color: colors.text, fontWeight: "600" }}>
              {account?.name ?? "Cadastre uma conta"}
            </Text>
            <Ionicons name="chevron-forward" color={colors.textMuted} />
          </Pressable>
          <Pressable onPress={() => setMore(!more)} style={styles.more}>
            <Text style={{ color: colors.primary, fontWeight: "700" }}>
              {more ? "Menos opções" : "Mais opções"}
            </Text>
            <Ionicons
              name={more ? "chevron-up" : "chevron-down"}
              color={colors.primary}
            />
          </Pressable>
          {more ? (
            <View
              style={[
                styles.moreBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.label, { color: colors.text }]}>Data</Text>
              <TextInput
                accessibilityLabel="Data da movimentação"
                value={transactionDate}
                onChangeText={setTransactionDate}
                placeholder="AAAA-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
              />
              <View style={styles.statusRow}>
                {(["PAID", "PENDING"] as const).map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setStatus(value)}
                    style={[
                      styles.statusButton,
                      {
                        borderColor:
                          status === value ? colors.primary : colors.border,
                        backgroundColor:
                          status === value ? colors.primarySoft : "transparent",
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          status === value ? colors.primary : colors.textMuted,
                        fontWeight: "700",
                      }}
                    >
                      {value === "PAID" ? "Pago" : "Pendente"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {mutation.error ? (
            <Text
              accessibilityRole="alert"
              style={{ color: colors.danger, textAlign: "center" }}
            >
              {mutation.error.message}
            </Text>
          ) : null}
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        >
          <Pressable
            disabled={!valid || mutation.isPending}
            onPress={() => mutation.mutate()}
            style={[
              styles.save,
              {
                backgroundColor: colors.primary,
                opacity: valid && !mutation.isPending ? 1 : 0.4,
              },
            ]}
          >
            <Text style={styles.saveText}>
              {mutation.isPending
                ? "Salvando…"
                : kind === "EXPENSE"
                  ? "Adicionar despesa"
                  : "Adicionar receita"}
            </Text>
          </Pressable>
        </View>
        <Modal
          visible={selector !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setSelector(null)}
        >
          <Pressable style={styles.backdrop} onPress={() => setSelector(null)}>
            <Pressable
              style={[styles.sheet, { backgroundColor: colors.surface }]}
              onPress={() => undefined}
            >
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Escolha {selector === "account" ? "a conta" : "a categoria"}
              </Text>
              {(selector === "account"
                ? (accounts.data ?? [])
                : availableCategories
              ).map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => {
                    if (selector === "account") setSelectedAccountId(option.id);
                    else setSelectedCategoryId(option.id);
                    setSelector(null);
                  }}
                  style={[styles.option, { borderBottomColor: colors.border }]}
                >
                  <Text style={{ color: colors.text, fontWeight: "600" }}>
                    {option.name}
                  </Text>
                  <Ionicons name="chevron-forward" color={colors.textMuted} />
                </Pressable>
              ))}
              {selector === "account" && !accounts.data?.length ? (
                <Pressable
                  onPress={() => {
                    setSelector(null);
                    router.replace({
                      pathname: "/settings/[section]",
                      params: { section: "account" },
                    });
                  }}
                  style={[styles.option, { borderBottomColor: colors.border }]}
                >
                  <Text style={{ color: colors.primary, fontWeight: "800" }}>
                    Cadastrar uma conta
                  </Text>
                  <Ionicons name="add-circle-outline" color={colors.primary} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setSelector(null)}
                style={styles.cancel}
              >
                <Text style={{ color: colors.primary, fontWeight: "800" }}>
                  Cancelar
                </Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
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
  close: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontWeight: "800", fontSize: 16 },
  content: { padding: spacing.lg },
  segment: {
    height: 50,
    flexDirection: "row",
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
  valueLabel: {
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: 1.5,
    marginTop: spacing.xxxl,
  },
  value: {
    textAlign: "center",
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1.5,
    marginTop: spacing.xs,
    marginBottom: spacing.xxl,
  },
  hiddenInput: { position: "absolute", opacity: 0, height: 1, width: 1 },
  label: {
    fontWeight: "700",
    fontSize: 13,
    marginBottom: spacing.xs,
    marginTop: spacing.md,
  },
  input: {
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  selector: {
    height: 58,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  selectorIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  more: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
  moreBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: spacing.md,
  },
  statusRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  statusButton: {
    flex: 1,
    alignItems: "center",
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  sheetTitle: { fontSize: 18, fontWeight: "800", marginBottom: spacing.sm },
  option: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
  },
  cancel: { alignItems: "center", paddingTop: spacing.lg },
  footer: { borderTopWidth: 1, padding: spacing.lg },
  save: {
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
});
