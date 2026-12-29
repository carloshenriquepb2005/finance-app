import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { month as copy } from "../i18n/month";
import type { CategoryItem } from "../services/family";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { CategoryPicker } from "./category-picker";
import { DateField } from "./date-field";
import { MoneyInput } from "./money-input";
import { Stepper } from "./stepper";
import { DescriptionField } from "./ui";
import { entry } from "../i18n/entry";

export type Line = {
  key: string;
  description: string;
  amount: string;
  date: string;
  categoryId?: string;
  installments: number;
};

/** One line of the monthly wizard: what, how much, and optional details. */
export function LineEditor({
  line,
  index,
  label,
  placeholder,
  categories,
  withInstallments,
  onChange,
  onRemove,
  hint,
  tone,
  problem,
}: {
  line: Line;
  index: number;
  label: string;
  placeholder: string;
  categories: CategoryItem[];
  withInstallments?: boolean;
  onChange: (patch: Partial<Line>) => void;
  onRemove: () => void;
  hint?: string;
  /** Green for money in, red for money out. */
  tone?: "success" | "danger";
  /** Shown under the line when it is missing something. */
  problem?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const accent = tone ? colors[tone] : undefined;
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: colors.surface, borderColor: problem ? colors.danger : colors.border },
        accent ? { borderLeftWidth: 5, borderLeftColor: accent } : null,
      ]}
    >
      <View style={styles.top}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          {tone ? (
            <Ionicons
              name={tone === "success" ? "add-circle" : "remove-circle"}
              size={20}
              color={accent}
            />
          ) : null}
          <Text style={{ color: accent ?? colors.textMuted, fontWeight: "700", fontSize: typography.label }}>
            {copy.lineLabel(index + 1)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.removeLine} (${index + 1})`}
          hitSlop={spacing.sm}
          onPress={onRemove}
          style={styles.remove}
        >
          <Ionicons name="trash-outline" size={22} color={colors.danger} />
        </Pressable>
      </View>
      {hint ? (
        <Text style={{ color: colors.primary, fontSize: typography.label, fontWeight: "700" }}>
          {hint}
        </Text>
      ) : null}
      <DescriptionField
        label={label}
        value={line.description}
        onChangeText={(description) => onChange({ description })}
        placeholder={placeholder}
      />
      <MoneyInput
        size="normal"
        label="Valor"
        value={line.amount}
        onChange={(amount) => onChange({ amount })}
      />
      {problem ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: typography.label, fontWeight: "700" }}>
          {problem}
        </Text>
      ) : null}
      {withInstallments ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: typography.label }}>
            {copy.card.installmentsShort}
          </Text>
          <Stepper
            label={copy.card.installmentsShort}
            value={line.installments}
            onChange={(installments) => onChange({ installments })}
            format={entry.installmentsOf}
          />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={styles.more}
      >
        <Text style={{ color: colors.primary, fontWeight: "700", fontSize: typography.label }}>
          {open ? "Menos detalhes" : "Categoria e dia"}
        </Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={colors.primary}
        />
      </Pressable>
      {open ? (
        <View style={{ gap: spacing.md }}>
          <CategoryPicker
            categories={categories}
            value={line.categoryId}
            onChange={(categoryId) => onChange({ categoryId })}
          />
          <DateField value={line.date} onChange={(date) => onChange({ date })} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.md,
  },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  remove: { width: touch.min, height: touch.min, alignItems: "center", justifyContent: "center" },
  more: { minHeight: touch.min - 8, flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
