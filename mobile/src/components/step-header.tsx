import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, typography } from "../theme/tokens";

export function StepHeader({
  stepLabel,
  current,
  total,
  title,
  hint,
}: {
  stepLabel: string;
  current: number;
  total: number;
  title: string;
  hint?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: colors.textMuted, fontWeight: "700", fontSize: typography.label }}>
        {stepLabel}
      </Text>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: current }}
        style={[styles.track, { backgroundColor: colors.border }]}
      >
        <View
          style={[
            styles.fill,
            { backgroundColor: colors.primary, width: `${(current / total) * 100}%` },
          ]}
        />
      </View>
      <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>
        {title}
      </Text>
      {hint ? (
        <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill },
});
