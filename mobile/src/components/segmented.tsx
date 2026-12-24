import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  /** Optional accent for the selected state. */
  tone?: "primary" | "success" | "danger";
};

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  };
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {options.map((option) => {
        const active = option.value === value;
        const tone = palette[option.tone ?? "primary"];
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[
              styles.item,
              active && { backgroundColor: tone.bg },
            ]}
          >
            <Text
              style={{
                color: active ? tone.fg : colors.textMuted,
                fontWeight: "800",
                fontSize: typography.body,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.xxs,
  },
  item: {
    flex: 1,
    minHeight: touch.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    paddingHorizontal: spacing.xs,
  },
});
