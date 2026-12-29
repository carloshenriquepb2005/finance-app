import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { common } from "../i18n/common";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { maskMoneyDigits, MONEY_MAX_TEXT, toMoneyInput } from "../utils/currency";

/**
 * Keeps a money field's text and value in step: the comma and the two cents
 * appear while typing, and nothing past 17 digits is accepted.
 */
export function useMoneyMask(value: string, onChange: (value: string) => void) {
  const [text, setText] = useState(toMoneyInput(value));
  // Only react to outside changes; typing keeps its own text.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (maskMoneyDigits(text).value !== value) setText(toMoneyInput(value));
  }
  return {
    text,
    onChangeText: (next: string) => {
      const masked = maskMoneyDigits(next);
      setText(masked.display);
      setSeen(masked.value);
      onChange(masked.value);
    },
  };
}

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
  editable = true,
  onCommit,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
  size?: "large" | "normal";
  editable?: boolean;
  /** Called when the field loses focus, with the final value. */
  onCommit?: (value: string) => void;
}) {
  const { colors } = useTheme();
  const mask = useMoneyMask(value, onChange);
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
            backgroundColor: editable ? colors.surface : colors.background,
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
          value={mask.text}
          editable={editable}
          onChangeText={mask.onChangeText}
          onBlur={() => onCommit?.(value)}
          onSubmitEditing={() => onCommit?.(value)}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={MONEY_MAX_TEXT}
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
  // minWidth: browsers give inputs a width of their own, wider than the phone.
  input: { flex: 1, minWidth: 0, fontWeight: "800", paddingVertical: spacing.xs },
});
