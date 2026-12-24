import { Ionicons } from "@expo/vector-icons";
import type { PropsWithChildren } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Href } from "expo-router";
import { copy } from "../i18n/family";
import { useTheme } from "../theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../theme/tokens";
import { goBackOr } from "../utils/navigation";

export function Screen({
  title,
  back,
  children,
}: PropsWithChildren<{ title: string; back?: Href }>) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.common.back}
              onPress={() => goBackOr(back)}
              hitSlop={spacing.sm}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
          ) : null}
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "soft" | "danger";
}) {
  const { colors } = useTheme();
  const background = {
    primary: colors.primary,
    soft: colors.primarySoft,
    danger: colors.dangerSoft,
  }[variant];
  const color = {
    primary: colors.onPrimary,
    soft: colors.primary,
    danger: colors.danger,
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: background, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <Text style={{ color, fontWeight: "800" }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  ...props
}: TextInputProps & { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xxs }}>
      {label ? (
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      ) : null}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={colors.textMuted}
        {...props}
        style={[
          styles.input,
          {
            color: colors.text,
            borderColor: colors.border,
            backgroundColor: colors.background,
          },
          props.multiline && styles.multiline,
        ]}
      />
    </View>
  );
}

export type Option = { value: string; label: string };

export function Chips({
  label,
  options,
  selected,
  onToggle,
}: {
  label?: string;
  options: Option[];
  selected: (string | null | undefined)[];
  onToggle: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      ) : null}
      <View style={styles.chips}>
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onToggle(option.value)}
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
                  color: active ? colors.onPrimary : colors.textMuted,
                  fontWeight: "700",
                  fontSize: typography.label,
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ErrorText({ error }: { error: Error | string | null }) {
  const { colors } = useTheme();
  if (!error) return null;
  return (
    <Text accessibilityRole="alert" style={{ color: colors.danger }}>
      {typeof error === "string" ? error : error.message}
    </Text>
  );
}

/** Alert.alert has no buttons on react-native-web, so web uses window.confirm. */
export function confirmAction(message: string, action: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(message)) action();
    return;
  }
  Alert.alert(message, undefined, [
    { text: copy.common.cancel, style: "cancel" },
    { text: copy.common.confirm, style: "destructive", onPress: action },
  ]);
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
    gap: spacing.md,
    width: "100%",
    maxWidth: layout.formMaxWidth,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  title: {
    fontSize: typography.headline + 2,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  button: {
    minHeight: 48,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  label: { fontSize: typography.caption, fontWeight: "700" },
  input: {
    minHeight: touch.min,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.body,
  },
  multiline: {
    minHeight: 110,
    paddingTop: spacing.sm,
    textAlignVertical: "top",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    minHeight: touch.chip,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
