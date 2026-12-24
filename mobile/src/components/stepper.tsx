import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 48,
  label,
  format,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  format?: (value: number) => string;
}) {
  const { colors } = useTheme();
  const button = (delta: number, icon: "remove" | "add", name: string) => {
    const disabled = value + delta < min || value + delta > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label}`}
        disabled={disabled}
        onPress={() => onChange(value + delta)}
        style={[
          styles.button,
          {
            backgroundColor: colors.primarySoft,
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={24} color={colors.primary} />
      </Pressable>
    );
  };
  return (
    <View style={styles.row}>
      {button(-1, "remove", "Diminuir")}
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.value, { color: colors.text }]}
      >
        {format ? format(value) : String(value)}
      </Text>
      {button(1, "add", "Aumentar")}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: spacing.sm,
  },
  button: {
    width: touch.min + spacing.lg,
    height: touch.min,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  value: {
    flex: 1,
    textAlign: "center",
    fontSize: typography.title,
    fontWeight: "800",
  },
});
