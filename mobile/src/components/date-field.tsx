import DateTimePicker from "@react-native-community/datetimepicker";
import { createElement, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { common } from "../i18n/common";
import { entry } from "../i18n/entry";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { formatDate, isRealDate, localDate } from "../utils/date";

function shiftDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

/** "Hoje / Ontem / Outro dia": no one has to type AAAA-MM-DD. */
export function DateField({
  value,
  onChange,
  label = entry.when,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const [picking, setPicking] = useState(false);
  const today = localDate();
  const yesterday = shiftDays(-1);
  const other = value !== today && value !== yesterday;
  const chip = (text: string, active: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Text
        style={{
          color: active ? colors.onPrimary : colors.text,
          fontWeight: "700",
          fontSize: typography.body,
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[styles.label, { color: colors.text }]}>
        {label}
        <Text style={{ color: colors.textMuted, fontWeight: "600" }}>
          {"  "}
          {formatDate(value)}
        </Text>
      </Text>
      <View style={styles.row}>
        {chip(common.today, value === today, () => onChange(today))}
        {chip(common.yesterday, value === yesterday, () => onChange(yesterday))}
        {chip(common.otherDay, other || picking, () => setPicking(true))}
      </View>
      {picking && Platform.OS === "web"
        ? createElement("input", {
            type: "date",
            value: isRealDate(value) ? value : today,
            max: "2100-12-31",
            "aria-label": label,
            style: {
              minHeight: touch.min,
              fontSize: typography.body,
              borderRadius: radius.md,
              border: `1px solid ${colors.border}`,
              padding: `0 ${spacing.md}px`,
              backgroundColor: colors.surface,
              color: colors.text,
            },
            onChange: (event: { target: { value: string } }) => {
              if (isRealDate(event.target.value)) onChange(event.target.value);
            },
          })
        : null}
      {picking && Platform.OS !== "web" ? (
        <DateTimePicker
          value={
            isRealDate(value)
              ? new Date(`${value}T12:00:00`)
              : new Date()
          }
          mode="date"
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={(_event, date) => {
            if (Platform.OS !== "ios") setPicking(false);
            if (date) onChange(localDate(date));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "700", fontSize: typography.label },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    minHeight: touch.min,
    justifyContent: "center",
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
});
