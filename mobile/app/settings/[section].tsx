import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as LocalAuthentication from "expo-local-authentication";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LoadingState } from "../../src/components/screen-state";
import { useToast } from "../../src/components/toast";
import { MoneyInput } from "../../src/components/money-input";
import { Segmented } from "../../src/components/segmented";
import { confirmAction } from "../../src/components/ui";
import { entry } from "../../src/i18n/entry";
import { useAuth } from "../../src/providers/auth-provider";
import { api, apiFile } from "../../src/services/api";
import { saveFile } from "../../src/services/files";
import { useTheme } from "../../src/theme/theme-provider";
import { common } from "../../src/i18n/common";
import { radius, spacing } from "../../src/theme/tokens";
import type { Profile } from "../../src/types/api";
import { formatCurrency } from "../../src/utils/currency";
import { goBackOr } from "../../src/utils/navigation";

const titles: Record<string, string> = {
  account: "Minha conta",
  security: "Segurança",
  export: "Exportar dados",
  help: "Ajuda e suporte",
  terms: "Termos de Uso",
  privacy: "Privacidade",
};

export default function SettingsSectionScreen() {
  const { section = "help" } = useLocalSearchParams<{ section: string }>();
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable onPress={() => goBackOr("/(tabs)/profile")} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>
          {titles[section] ?? "Configurações"}
        </Text>
        <View style={{ width: 24 }} />
      </View>
      {section === "account" ? (
        <AccountSettings />
      ) : section === "security" ? (
        <SecuritySettings />
      ) : section === "export" ? (
        <ExportSettings />
      ) : section === "terms" || section === "privacy" ? (
        <LegalDocument kind={section} />
      ) : (
        <HelpSettings />
      )}
    </SafeAreaView>
  );
}

function AccountSettings() {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const [deleteText, setDeleteText] = useState("");
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Profile>("/profile"),
  });
  const [name, setName] = useState<string>();
  const [accountName, setAccountName] = useState("");
  const [initialBalance, setInitialBalance] = useState("");
  const [accountType, setAccountType] = useState<"CHECKING" | "SAVINGS" | "INVESTMENT">("CHECKING");
  type Account = {
    id: string;
    name: string;
    type: string;
    currentBalance: string;
  };
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<Account[]>("/accounts"),
  });
  const effectiveName = name ?? profile.data?.name ?? "";
  const save = useMutation({
    mutationFn: () =>
      api<Profile>("/profile", {
        method: "PATCH",
        body: JSON.stringify({ name: effectiveName.trim() }),
      }),
    onSuccess: (data) => {
      client.setQueryData(["profile"], data);
      setName(data.name);
      toast("Dados atualizados ✓");
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      api("/profile", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "EXCLUIR" }),
      }),
    onSuccess: async () => {
      await signOut();
      router.replace("/(auth)/sign-in");
    },
  });
  const createAccount = useMutation({
    mutationFn: () =>
      api<Account>("/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: accountName.trim(),
          type: accountType,
          initialBalance: initialBalance || "0.00",
          color: "#5B5CE2",
          icon: accountType === "CHECKING" ? "wallet" : "cash",
        }),
      }),
    onSuccess: async () => {
      setAccountName("");
      setInitialBalance("");
      setAccountType("CHECKING");
      // Every screen that lists accounts (entry form, month wizard) refreshes.
      await client.invalidateQueries({ queryKey: ["accounts"] });
    },
  });
  const deactivateAccount = useMutation({
    mutationFn: (id: string) => api(`/accounts/${id}`, { method: "DELETE" }),
    onSuccess: () => accounts.refetch(),
  });
  if (profile.isLoading) return <LoadingState />;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.label, { color: colors.text }]}>Nome</Text>
      <TextInput
        value={effectiveName}
        onChangeText={setName}
        style={[
          styles.input,
          {
            color: colors.text,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      />
      <Text style={[styles.label, { color: colors.text }]}>E-mail</Text>
      <View
        style={[
          styles.readonly,
          { borderColor: colors.border, backgroundColor: colors.surface },
        ]}
      >
        <Text style={{ color: colors.textMuted }}>{profile.data?.email}</Text>
      </View>
      {save.error ||
      remove.error ||
      createAccount.error ||
      deactivateAccount.error ? (
        <Text style={{ color: colors.danger }}>
          {
            (
              save.error ??
              remove.error ??
              createAccount.error ??
              deactivateAccount.error
            )?.message
          }
        </Text>
      ) : null}
      <ActionButton
        label={save.isPending ? "Salvando…" : "Salvar alterações"}
        onPress={() => save.mutate()}
        disabled={effectiveName.trim().length < 2 || save.isPending}
      />
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Minhas contas
      </Text>
      {(accounts.data ?? []).map((account) => (
        <View
          key={account.id}
          style={[
            styles.accountRow,
            { borderColor: colors.border, backgroundColor: colors.surface },
          ]}
        >
          <Ionicons name="wallet-outline" size={21} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {account.name}
            </Text>
            <Text style={{ color: colors.textMuted }}>
              {formatCurrency(account.currentBalance)}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={`Desativar ${account.name}`}
            onPress={() =>
              confirmAction(
                common.dialogs.deactivateAccountBody,
                () => deactivateAccount.mutate(account.id),
                { title: common.dialogs.deactivateAccount, confirmLabel: common.dialogs.deactivate },
              )
            }
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        </View>
      ))}
      <TextInput
        value={accountName}
        onChangeText={setAccountName}
        placeholder="Nome da nova conta"
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          {
            color: colors.text,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      />
      <Segmented
        label={entry.accountType.label}
        value={accountType}
        onChange={setAccountType}
        options={[
          { value: "CHECKING", label: entry.accountType.CHECKING },
          { value: "SAVINGS", label: entry.accountType.SAVINGS },
          { value: "INVESTMENT", label: entry.accountType.INVESTMENT },
        ]}
      />
      <MoneyInput
        size="normal"
        label={entry.accountType.initialBalance}
        value={initialBalance}
        onChange={setInitialBalance}
      />
      <ActionButton
        label={createAccount.isPending ? "Criando…" : "Criar conta"}
        icon="add-circle-outline"
        onPress={() => createAccount.mutate()}
        disabled={accountName.trim().length < 2 || createAccount.isPending}
      />
      <Text style={{ color: colors.textMuted }}>
        Para excluir sua conta, digite EXCLUIR no campo abaixo.
      </Text>
      <TextInput
        accessibilityLabel="Digite EXCLUIR para confirmar"
        autoCapitalize="characters"
        value={deleteText}
        onChangeText={setDeleteText}
        placeholder="EXCLUIR"
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        disabled={deleteText.trim().toUpperCase() !== "EXCLUIR" || remove.isPending}
        onPress={() =>
          confirmAction(
            common.dialogs.deleteProfileBody,
            () => remove.mutate(),
            { title: common.dialogs.deleteProfile, confirmLabel: common.dialogs.deleteProfileConfirm },
          )
        }
        style={[
          styles.dangerButton,
          {
            borderColor: colors.danger,
            opacity: deleteText.trim().toUpperCase() === "EXCLUIR" ? 1 : 0.5,
          },
        ]}
      >
        <Text style={{ color: colors.danger, fontWeight: "800" }}>
          Excluir minha conta
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function SecuritySettings() {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [supported, setSupported] = useState<boolean>();
  useEffect(() => {
    void Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      AsyncStorage.getItem("finora.biometricEnabled"),
    ]).then(([hardware, enrolled, saved]) => {
      setSupported(hardware && enrolled);
      setEnabled(saved === "true");
    });
  }, []);
  const toggle = async (value: boolean) => {
    if (value) {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Ativar acesso biométrico",
        cancelLabel: "Cancelar",
      });
      if (!result.success) return;
    }
    setEnabled(value);
    await AsyncStorage.setItem("finora.biometricEnabled", String(value));
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View
        style={[
          styles.row,
          { borderColor: colors.border, backgroundColor: colors.surface },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>
            Biometria
          </Text>
          <Text style={{ color: colors.textMuted, marginTop: 4 }}>
            {supported === false
              ? "Nenhuma biometria cadastrada neste aparelho."
              : "Exigir confirmação biométrica ao abrir o app."}
          </Text>
        </View>
        <Switch
          value={enabled}
          disabled={!supported}
          onValueChange={(value) => void toggle(value)}
          trackColor={{ true: colors.primary }}
        />
      </View>
      <Text style={{ color: colors.textMuted }}>
        Sua senha e seus dados biométricos nunca são enviados ao Finora.
      </Text>
    </ScrollView>
  );
}

function ExportSettings() {
  const { colors } = useTheme();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const csv = async () => {
    setBusy(true);
    try {
      const content = await apiFile("/exports/transactions.csv");
      await saveFile(content, "finora-lancamentos.csv", "text/csv", "Lançamentos Finora");
      setMessage("Exportação concluída.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Falha na exportação.",
      );
    } finally {
      setBusy(false);
    }
  };
  const pdf = async () => {
    setBusy(true);
    try {
      const content = await apiFile("/exports/monthly-report.pdf");
      await saveFile(content, "finora-relatorio.pdf", "application/pdf", "Relatório Finora");
      setMessage(
        Platform.OS === "web"
          ? "Relatório baixado."
          : "Relatório pronto. Escolha onde salvar ou com qual app abrir.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Falha na exportação.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={{ color: colors.textMuted }}>
        Seus arquivos são gerados sob demanda e contêm somente os dados da sua
        conta.
      </Text>
      <ActionButton
        label="Exportar lançamentos (CSV)"
        icon="document-text-outline"
        disabled={busy}
        onPress={() => void csv()}
      />
      <ActionButton
        label="Baixar relatório mensal (PDF)"
        icon="document-outline"
        disabled={busy}
        onPress={() => void pdf()}
      />
      {message ? (
        <Text accessibilityRole="alert" style={{ color: colors.text }}>
          {message}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function HelpSettings() {
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.rowTitle, { color: colors.text }]}>
        Como posso ajudar?
      </Text>
      <Text style={{ color: colors.textMuted, lineHeight: 22 }}>
        Para lançar um gasto, uma entrada ou o que guardou, toque no botão + do
        meio. Toque em um lançamento para editar, duplicar ou excluir. Em
        Planejar, use o botão + para criar metas e limites de gastos.
      </Text>
      <ActionButton
        label="Falar com o suporte"
        icon="mail-outline"
        onPress={() =>
          void Linking.openURL(
            "mailto:suporte@finora.app?subject=Ajuda%20com%20o%20Finora",
          )
        }
      />
      <Pressable
        onPress={() =>
          router.push({
            pathname: "/settings/[section]",
            params: { section: "terms" },
          })
        }
        style={styles.link}
      >
        <Text style={{ color: colors.primary }}>Termos de Uso</Text>
      </Pressable>
      <Pressable
        onPress={() =>
          router.push({
            pathname: "/settings/[section]",
            params: { section: "privacy" },
          })
        }
        style={styles.link}
      >
        <Text style={{ color: colors.primary }}>Política de Privacidade</Text>
      </Pressable>
    </ScrollView>
  );
}

function LegalDocument({ kind }: { kind: "terms" | "privacy" }) {
  const { colors } = useTheme();
  const body =
    kind === "terms"
      ? "Ao usar o Finora, você concorda em fornecer informações corretas e manter suas credenciais seguras. O aplicativo auxilia na organização financeira, mas não oferece aconselhamento financeiro. Assinaturas podem ser gerenciadas pela loja do aparelho."
      : "O Finora usa autenticação segura e armazena seus dados financeiros vinculados exclusivamente à sua conta. Não vendemos seus dados. Você pode exportar ou excluir suas informações a qualquer momento em Minha conta.";
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={{ color: colors.text, lineHeight: 24 }}>{body}</Text>
      <Text style={{ color: colors.textMuted }}>
        Atualizado em 9 de setembro de 2026.
      </Text>
    </ScrollView>
  );
}

function ActionButton({
  label,
  onPress,
  disabled,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        { backgroundColor: colors.primary, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      {icon ? <Ionicons name={icon} color="#FFF" size={20} /> : null}
      <Text style={{ color: "#FFF", fontWeight: "800" }}>{label}</Text>
    </Pressable>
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
  title: { fontSize: 17, fontWeight: "800" },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
    gap: spacing.md,
  },
  label: { fontWeight: "700", marginTop: spacing.sm },
  input: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  readonly: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    justifyContent: "center",
  },
  action: {
    height: 54,
    borderRadius: radius.lg,
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerButton: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  rowTitle: { fontSize: 17, fontWeight: "800" },
  sectionTitle: { fontSize: 18, fontWeight: "800", marginTop: spacing.lg },
  accountRow: {
    minHeight: 60,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  link: { paddingVertical: spacing.sm },
});
