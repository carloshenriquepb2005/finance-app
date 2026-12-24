import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../src/theme/theme-provider";
import { radius, spacing } from "../src/theme/tokens";
import { useAuth } from "../src/providers/auth-provider";
import { demoMode } from "../src/services/supabase";

const width = Dimensions.get("window").width;
const pages = [
  {
    icon: "wallet-outline" as const,
    title: "Controle sem complicação",
    body: "Entradas, gastos e saldo organizados em um só lugar.",
  },
  {
    icon: "pie-chart-outline" as const,
    title: "Entenda seus gastos",
    body: "Veja padrões com clareza e tome decisões mais conscientes.",
  },
  {
    icon: "flag-outline" as const,
    title: "Alcance seus objetivos",
    body: "Planeje limites de gastos e acompanhe cada progresso.",
  },
];

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList>(null);
  const handleViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) =>
      setIndex(viewableItems[0]?.index ?? 0),
    [],
  );
  const finish = async () => {
    await AsyncStorage.setItem("finora.onboarded", "true");
    router.replace(session || demoMode ? "/(tabs)" : "/(auth)/sign-in");
  };
  const next = () =>
    index === pages.length - 1
      ? void finish()
      : list.current?.scrollToIndex({ index: index + 1 });
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <Text style={[styles.brand, { color: colors.text }]}>finora</Text>
        <Pressable onPress={() => void finish()} accessibilityRole="button">
          <Text style={{ color: colors.textMuted }}>Pular</Text>
        </Pressable>
      </View>
      <FlatList
        ref={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={pages}
        keyExtractor={(item) => item.title}
        onViewableItemsChanged={handleViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          <View style={[styles.page, { width }]}>
            <View style={[styles.art, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name={item.icon} size={68} color={colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>
              {item.title}
            </Text>
            <Text style={[styles.body, { color: colors.textMuted }]}>
              {item.body}
            </Text>
          </View>
        )}
      />
      <View style={styles.footer}>
        <View style={styles.dots}>
          {pages.map((page, dot) => (
            <View
              key={page.title}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    dot === index ? colors.primary : colors.border,
                  width: dot === index ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>
        <Pressable
          onPress={next}
          accessibilityRole="button"
          style={[styles.button, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.buttonText}>
            {index === pages.length - 1 ? "Começar agora" : "Continuar"}
          </Text>
          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.xl,
  },
  brand: { fontSize: 22, fontWeight: "800", letterSpacing: -1 },
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xxl,
  },
  art: {
    width: 176,
    height: 176,
    borderRadius: 54,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-4deg" }],
  },
  title: {
    marginTop: spacing.xxxl,
    fontSize: 29,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.8,
  },
  body: {
    marginTop: spacing.md,
    fontSize: 17,
    lineHeight: 25,
    textAlign: "center",
    maxWidth: 320,
  },
  footer: { padding: spacing.xl },
  dots: {
    height: 24,
    flexDirection: "row",
    gap: spacing.xs,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  dot: { height: 8, borderRadius: 4 },
  button: {
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.xs,
  },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
});
