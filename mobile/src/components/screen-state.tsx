import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme/theme-provider";
import { spacing } from "../theme/tokens";

/** Spinner with a line saying what is actually being loaded. */
export function LoadingState({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg }}
    >
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.textMuted, marginTop: spacing.sm, textAlign: "center" }}>
        {label}
      </Text>
    </View>
  );
}
export function ErrorState({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", padding: spacing.xxl }}>
      <Ionicons
        name="cloud-offline-outline"
        size={36}
        color={colors.textMuted}
      />
      <Text
        style={{ color: colors.text, fontWeight: "700", marginTop: spacing.md }}
      >
        Não conseguimos carregar
      </Text>
      <Text
        style={{
          color: colors.textMuted,
          textAlign: "center",
          marginVertical: spacing.sm,
        }}
      >
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={retry}
        style={{
          backgroundColor: colors.primary,
          borderRadius: 12,
          paddingHorizontal: 20,
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
          Tentar novamente
        </Text>
      </Pressable>
    </View>
  );
}
