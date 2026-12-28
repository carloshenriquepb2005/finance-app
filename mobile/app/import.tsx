import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PaymentPicker } from "../src/components/payment-picker";
import { Button, ErrorText } from "../src/components/ui";
import { common } from "../src/i18n/common";
import { importer as t } from "../src/i18n/import";
import { api, apiUpload } from "../src/services/api";
import { useAccounts } from "../src/services/family";
import { invalidateFinance, type ImportSummary } from "../src/services/finance";
import { useTheme } from "../src/theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../src/theme/tokens";
import { formatDate } from "../src/utils/date";
import { goBackOr } from "../src/utils/navigation";

type UploadResult = { id: string | null; total: number; created: number; alreadyHandled: number };

export default function ImportScreen() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const accounts = useAccounts("mine");
  const [accountId, setAccountId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const open = useQuery({
    queryKey: ["statement-imports"],
    queryFn: () => api<ImportSummary[]>("/statement-imports"),
  });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pick a default once the data arrives
    if (!accountId && accounts.data?.[0]) setAccountId(accounts.data[0].id);
  }, [accounts.data, accountId]);

  const pick = async () => {
    if (!accountId) {
      setError(t.needAccount);
      return;
    }
    setError(null);
    setNotice(null);
    // Android and iOS open the system file picker, which needs no storage
    // permission. If it cannot open, say so instead of failing silently.
    let picked: DocumentPicker.DocumentPickerResult;
    setPicking(true);
    try {
      picked = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: ["*/*"],
      });
    } catch {
      setError(t.pickerFailed);
      return;
    } finally {
      setPicking(false);
    }
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return;
    if (asset.size && asset.size > 5 * 1024 * 1024) {
      setError(t.tooLarge);
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("accountId", accountId);
      if (Platform.OS === "web" && asset.file) form.append("file", asset.file, asset.name);
      // Expo's fetch only sends real Blobs; expo-file-system's File is one.
      else form.append("file", new File(asset.uri) as unknown as Blob, asset.name);
      const result = await apiUpload<UploadResult>("/statement-imports", form);
      await invalidateFinance(client);
      if (!result.created && !result.id) setNotice(t.alreadyDone);
      else if (result.id) router.push({ pathname: "/statement/[id]", params: { id: result.id } });
      setNotice((current) => current ?? t.uploaded(result.created, result.alreadyHandled));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.readFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>
          {t.title}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{t.howTo}</Text>
        <PaymentPicker
          label={t.chooseAccount}
          accounts={accounts.data ?? []}
          cards={[]}
          allowCards={false}
          value={accountId ? { kind: "account", id: accountId } : null}
          onChange={(choice) => setAccountId(choice.id)}
        />
        <Button
          label={busy ? t.uploading : picking ? t.opening : t.chooseFile}
          disabled={busy || picking}
          onPress={() => void pick()}
        />
        <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
          {accountId || accounts.isLoading ? t.formats : t.needAccount}
        </Text>
        <ErrorText error={error} />
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.success, fontSize: typography.body, fontWeight: "700" }}>
            {notice}
          </Text>
        ) : null}
        {open.data?.length ? (
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>
              {t.inProgress}
            </Text>
            {open.data.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/statement/[id]", params: { id: item.id } })}
                style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
                    {item.account.name} · {item.fileName}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
                    {formatDate(item.createdAt)} · {t.linesLeft(item.counts.PENDING)}
                  </Text>
                </View>
                <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.label }}>{t.continue}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Button variant="soft" label={common.back} onPress={() => goBackOr("/(tabs)")} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
  item: { minHeight: touch.min + 12, flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
});
