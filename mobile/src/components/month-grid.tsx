import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { month as copy } from "../i18n/month";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { localMonth } from "../utils/date";

/** Pick a month with one tap: the year on top, its twelve months below. */
export function MonthGrid({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
  const { colors } = useTheme();
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const today = localMonth();
  const arrow = (delta: number, label: string, icon: "chevron-back" | "chevron-forward") => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => setYear((current) => current + delta)}
      style={[styles.arrow, { borderColor: colors.border, backgroundColor: colors.surface }]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.yearRow}>
        {arrow(-1, copy.previousYear, "chevron-back")}
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}>
          {year}
        </Text>
        {arrow(1, copy.nextYear, "chevron-forward")}
      </View>
      <View accessibilityRole="radiogroup" style={styles.grid}>
        {copy.monthNames.map((name, index) => {
          const month = `${year}-${String(index + 1).padStart(2, "0")}`;
          const active = month === value;
          const current = month === today;
          return (
            <Pressable
              key={month}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${name} ${year}${current ? `, ${copy.currentMonth}` : ""}`}
              onPress={() => onChange(month)}
              style={[
                styles.cell,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : current ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: "800", fontSize: typography.body }}>
                {name}
              </Text>
              {current ? (
                <Text style={{ color: active ? colors.onPrimary : colors.primary, fontSize: typography.caption, fontWeight: "700" }}>
                  {copy.currentMonth}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  yearRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  arrow: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  cell: {
    width: "31.5%",
    minHeight: touch.min + 12,
    borderWidth: 1,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
});
