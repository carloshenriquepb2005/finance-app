import { Ionicons } from "@expo/vector-icons";
import { isRunningInExpoGo } from "expo";
import type { ProductSubscription, Purchase } from "expo-iap";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LoadingState } from "../src/components/screen-state";
import { api } from "../src/services/api";
import { demoMode } from "../src/services/supabase";
import { useTheme } from "../src/theme/theme-provider";
import { radius, spacing } from "../src/theme/tokens";
import { goBackOr } from "../src/utils/navigation";

const productIds: [string, string] = [
  "finora_premium_monthly",
  "finora_premium_yearly",
];
const benefits = [
  "Contas e cartões ilimitados",
  "Relatórios e insights avançados",
  "Exportação em PDF e CSV",
  "Metas e orçamentos ilimitados",
];

type IapModule = typeof import("expo-iap");

export default function PremiumRoute() {
  const expoGo = Platform.OS !== "web" && isRunningInExpoGo();
  const [iap, setIap] = useState<IapModule | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (expoGo) return;
    void import("expo-iap")
      .then(setIap)
      .catch(() => setLoadFailed(true));
  }, [expoGo]);

  if (expoGo || loadFailed) return <StoreUnavailable expoGo={expoGo} />;
  if (!iap) return <LoadingState />;
  return <PremiumScreen iap={iap} />;
}

function StoreUnavailable({ expoGo }: { expoGo: boolean }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Voltar"
          onPress={() => goBackOr("/(tabs)/profile")}
          style={[
            styles.close,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Premium</Text>
        <View style={{ width: 42 }} />
      </View>
      <View style={styles.unavailableContent}>
        <View style={[styles.crown, { backgroundColor: colors.primarySoft }]}>
          <Ionicons
            name="phone-portrait-outline"
            size={40}
            color={colors.primary}
          />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Loja indisponível neste ambiente</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          {expoGo
            ? "O Expo Go não inclui o módulo nativo de compras. O restante do aplicativo continua disponível; assinaturas podem ser testadas em um development build."
            : "Não foi possível carregar a loja do aparelho agora. Reinicie o aplicativo e tente novamente."}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => goBackOr("/(tabs)/profile")}
          style={[
            styles.buy,
            { backgroundColor: colors.primary, alignSelf: "stretch" },
          ]}
        >
          <Text style={styles.buyText}>Voltar ao perfil</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function PremiumScreen({ iap }: { iap: IapModule }) {
  const { colors } = useTheme();
  const { getAvailablePurchases, useIAP } = iap;
  const [selected, setSelected] = useState(productIds[1]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const processPurchase = async (purchase: Purchase) => {
    if (
      Platform.OS !== "android" ||
      !purchase.purchaseToken ||
      !productIds.includes(purchase.productId)
    )
      return;
    await api("/subscriptions/google-play/verify", {
      method: "POST",
      body: JSON.stringify({
        productId: purchase.productId,
        purchaseToken: purchase.purchaseToken,
      }),
    });
    await finishTransaction({ purchase, isConsumable: false });
    setMessage("Premium ativado com sucesso.");
  };
  const {
    connected,
    subscriptions,
    fetchProducts,
    requestPurchase,
    finishTransaction,
  } = useIAP({
    onPurchaseSuccess: (purchase) => {
      void processPurchase(purchase).catch(() =>
        setMessage(
          "A compra foi recebida, mas ainda não conseguimos confirmar. Tente restaurar.",
        ),
      );
    },
    onPurchaseError: (error) => setMessage(error.message),
    onError: (error) => setMessage(error.message),
  });
  useEffect(() => {
    if (connected) void fetchProducts({ skus: productIds, type: "subs" });
  }, [connected, fetchProducts]);
  const plan = (id: string) => subscriptions.find((item) => item.id === id);
  const buy = async () => {
    if (demoMode)
      return setMessage(
        "Compras ficam disponíveis em um development build ligado à Play Store.",
      );
    const product = plan(selected);
    if (!product) return setMessage("A loja ainda não retornou este plano.");
    setBusy(true);
    setMessage("");
    try {
      const offer =
        Platform.OS === "android"
          ? product.subscriptionOffers?.find((item) => item.offerTokenAndroid)
              ?.offerTokenAndroid
          : undefined;
      await requestPurchase({
        type: "subs",
        request: {
          apple: { sku: selected },
          google: {
            skus: [selected],
            subscriptionOffers: offer
              ? [{ sku: selected, offerToken: offer }]
              : undefined,
          },
        },
      });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir a compra.",
      );
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    setBusy(true);
    setMessage("");
    try {
      const purchases = await getAvailablePurchases();
      const valid = purchases.filter(
        (item) => item.purchaseToken && productIds.includes(item.productId),
      );
      if (!valid.length)
        setMessage(
          "Nenhuma assinatura ativa foi encontrada nesta conta Google.",
        );
      else {
        for (const purchase of valid) await processPurchase(purchase);
        setMessage("Compras restauradas com sucesso.");
      }
    } catch {
      setMessage("Não conseguimos restaurar suas compras agora.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goBackOr("/(tabs)/profile")}
          style={[
            styles.close,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Finora Premium
        </Text>
        <View style={{ width: 42 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.crown, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="diamond-outline" size={40} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>
          Controle total da sua vida financeira
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Mais recursos para planejar, entender e evoluir no seu ritmo.
        </Text>
        <View style={styles.benefits}>
          {benefits.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <View
                style={[styles.check, { backgroundColor: colors.successSoft }]}
              >
                <Ionicons name="checkmark" size={16} color={colors.success} />
              </View>
              <Text style={{ color: colors.text, fontWeight: "600", flex: 1 }}>
                {benefit}
              </Text>
            </View>
          ))}
        </View>
        <PlanCard
          product={plan(productIds[0])}
          label="Mensal"
          selected={selected === productIds[0]}
          onPress={() => setSelected(productIds[0])}
        />
        <PlanCard
          product={plan(productIds[1])}
          label="Anual"
          badge="MELHOR VALOR"
          selected={selected === productIds[1]}
          onPress={() => setSelected(productIds[1])}
        />
        {message ? (
          <Text
            accessibilityRole="alert"
            style={[
              styles.message,
              {
                color: message.includes("sucesso")
                  ? colors.success
                  : colors.textMuted,
              },
            ]}
          >
            {message}
          </Text>
        ) : null}
        <Pressable
          disabled={busy}
          onPress={() => void buy()}
          style={[
            styles.buy,
            { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
          ]}
        >
          <Text style={styles.buyText}>
            {busy ? "Aguarde…" : "Assinar Premium"}
          </Text>
        </Pressable>
        <Pressable disabled={busy} onPress={() => void restore()}>
          <Text style={[styles.restore, { color: colors.primary }]}>
            Restaurar compras
          </Text>
        </Pressable>
        <Text style={[styles.legal, { color: colors.textMuted }]}>
          A assinatura renova automaticamente e pode ser cancelada na Google
          Play. O preço final e o período são exibidos pela loja antes da
          confirmação.
        </Text>
        <View style={styles.links}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/settings/[section]",
                params: { section: "terms" },
              })
            }
          >
            <Text style={{ color: colors.textMuted }}>Termos de Uso</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted }}>·</Text>
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/settings/[section]",
                params: { section: "privacy" },
              })
            }
          >
            <Text style={{ color: colors.textMuted }}>Privacidade</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PlanCard({
  product,
  label,
  badge,
  selected,
  onPress,
}: {
  product?: ProductSubscription;
  label: string;
  badge?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.planCard,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.primary : colors.border,
          borderWidth: selected ? 2 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.radio,
          { borderColor: selected ? colors.primary : colors.border },
        ]}
      >
        {selected ? (
          <View
            style={[styles.radioInner, { backgroundColor: colors.primary }]}
          />
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
          }}
        >
          <Text style={[styles.planLabel, { color: colors.text }]}>
            {label}
          </Text>
          {badge ? (
            <View
              style={[styles.badge, { backgroundColor: colors.successSoft }]}
            >
              <Text
                style={{
                  color: colors.success,
                  fontWeight: "800",
                  fontSize: 9,
                }}
              >
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={{ color: colors.textMuted, marginTop: 4 }}>
          {product?.displayPrice ?? "Preço carregado pela loja"}
        </Text>
      </View>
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
  close: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontWeight: "800", fontSize: 16 },
  content: {
    padding: spacing.xl,
    paddingTop: spacing.sm,
    alignItems: "stretch",
  },
  unavailableContent: {
    flex: 1,
    padding: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  crown: {
    width: 78,
    height: 78,
    borderRadius: 26,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.8,
    marginTop: spacing.xl,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: spacing.sm,
  },
  benefits: { gap: spacing.md, marginVertical: spacing.xl },
  benefit: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  check: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  planCard: {
    minHeight: 76,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: { width: 12, height: 12, borderRadius: 6 },
  planLabel: { fontSize: 16, fontWeight: "800" },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  message: { textAlign: "center", marginTop: spacing.sm, lineHeight: 19 },
  buy: {
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.lg,
  },
  buyText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
  restore: { textAlign: "center", fontWeight: "700", padding: spacing.lg },
  legal: { textAlign: "center", fontSize: 11, lineHeight: 17 },
  links: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
