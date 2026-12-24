import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, typography } from "../theme/tokens";

export function StepHeader({
  stepLabel,
  current,
  total,
  title,
  hint,
  tone,
}: {
  stepLabel: string;
  current: number;
  total: number;
  title: string;
  hint?: string;
  /** Marks the step as money in (green +) or money out (red −). */
  tone?: "success" | "danger";
}) {
  const { colors } = useTheme();
  const accent = tone ? colors[tone] : colors.primary;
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
            { backgroundColor: accent, width: `${(current / total) * 100}%` },
          ]}
        />
      </View>
      <View style={styles.titleRow}>
        {tone ? (
          <View style={[styles.badge, { backgroundColor: tone === "success" ? colors.successSoft : colors.dangerSoft }]}>
            <Ionicons name={tone === "success" ? "add" : "remove"} size={26} color={accent} />
          </View>
        ) : null}
        <Text accessibilityRole="header" style={{ flex: 1, color: tone ? accent : colors.text, fontWeight: "800", fontSize: typography.headline }}>
          {title}
        </Text>
      </View>
      {hint ? (
        <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
