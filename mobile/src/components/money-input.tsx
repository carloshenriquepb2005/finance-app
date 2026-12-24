import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { common } from "../i18n/common";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { parseMoneyInput, toMoneyInput } from "../utils/currency";

/**
 * A visible, always editable money field. `value` is a decimal string
 * ("1500.50") or "" and `onChange` receives the same shape.
 */
export function MoneyInput({
  value,
  onChange,
  label,
  placeholder = "0,00",
  autoFocus,
  size = "large",
  onCommit,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
  size?: "large" | "normal";
  /** Called when the field loses focus, with the final value. */
  onCommit?: (value: string) => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(toMoneyInput(value));
  // Only react to outside changes; typing keeps its own text.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (parseMoneyInput(text) !== value) setText(toMoneyInput(value));
  }
  const large = size === "large";
  return (
    <View style={{ gap: spacing.xxs }}>
      {label ? (
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            minHeight: large ? 64 : touch.min,
          },
        ]}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontWeight: "800",
            fontSize: large ? typography.title : typography.body,
          }}
        >
          R$
        </Text>
        <TextInput
          accessibilityLabel={label ?? common.value}
          value={text}
          onChangeText={(next) => {
            const cleaned = next.replace(/[^\d.,]/g, "");
            setText(cleaned);
            onChange(parseMoneyInput(cleaned));
          }}
          onBlur={() => {
            setText(toMoneyInput(value));
            onCommit?.(value);
          }}
          onSubmitEditing={() => onCommit?.(value)}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoFocus={autoFocus}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              color: colors.text,
              fontSize: large ? typography.headline + 4 : typography.body,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "700", fontSize: typography.label },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  input: { flex: 1, fontWeight: "800", paddingVertical: spacing.xs },
});
