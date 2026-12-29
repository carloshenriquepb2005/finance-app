import { Ionicons } from "@expo/vector-icons";
import type { PropsWithChildren, Ref } from "react";
import {
  Pressable,
  type ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Href } from "expo-router";
import { DESCRIPTION_MAX_LENGTH } from "../constants/limits";
import { showDialog, type DialogTone } from "./dialog";
import { FormScroll } from "./keyboard";
import { copy } from "../i18n/family";
import { useTheme } from "../theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../theme/tokens";
import { goBackOr } from "../utils/navigation";

export function Screen({
  title,
  back,
  onBack,
  scrollRef,
  children,
}: PropsWithChildren<{
  title: string;
  /** Where the arrow goes when there is no history to go back to. */
  back?: Href;
  /** Replaces the arrow's action (tabs opened from inside another tab). */
  onBack?: () => void;
  scrollRef?: Ref<ScrollView>;
}>) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <FormScroll ref={scrollRef} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          {back || onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.common.back}
              onPress={() => (onBack ? onBack() : goBackOr(back ?? "/(tabs)"))}
              hitSlop={spacing.sm}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
          ) : null}
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>
        {children}
      </FormScroll>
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
  variant?: "primary" | "soft" | "danger" | "success";
}) {
  const { colors } = useTheme();
  const background = {
    primary: colors.primary,
    soft: colors.primarySoft,
    danger: colors.dangerSoft,
    success: colors.successSoft,
  }[variant];
  const color = {
    primary: colors.onPrimary,
    soft: colors.primary,
    danger: colors.danger,
    success: colors.success,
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

/** An entry's description: at most 50 characters, with a live counter. */
export function DescriptionField({
  label,
  value,
  onChangeText,
  ...props
}: Omit<TextInputProps, "maxLength" | "value" | "onChangeText"> & {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xxs }}>
      <Field
        label={label}
        value={value}
        maxLength={DESCRIPTION_MAX_LENGTH}
        onChangeText={(text) => onChangeText(text.slice(0, DESCRIPTION_MAX_LENGTH))}
        {...props}
      />
      <Text
        accessibilityLabel={copy.common.charactersLeft(DESCRIPTION_MAX_LENGTH - value.length)}
        style={{ color: colors.textMuted, fontSize: typography.caption, textAlign: "right" }}
      >
        {value.length}/{DESCRIPTION_MAX_LENGTH}
      </Text>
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

/** A yes/no choice: tapping anywhere on the line flips the switch. */
export function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xxs }}>
      <View style={styles.toggle}>
        <Text
          onPress={() => onChange(!value)}
          style={{ color: colors.text, flex: 1, fontWeight: "700", fontSize: typography.body }}
        >
          {label}
        </Text>
        <Switch
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{ true: colors.primary, false: colors.border }}
        />
      </View>
      {hint ? (
        <Text style={{ color: colors.textMuted, fontSize: typography.label }}>{hint}</Text>
      ) : null}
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

/**
 * Asks before doing something, in the app's own dialog (same look on web
 * and phones). Without a title, the message itself is the question.
 */
export function confirmAction(
  message: string,
  action: () => void,
  options: {
    title?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: DialogTone;
  } = {},
) {
  showDialog({
    title: options.title ?? message,
    message: options.title ? message : undefined,
    tone: options.tone ?? "danger",
    actions: [
      { label: options.confirmLabel ?? copy.common.confirm, onPress: action },
      { label: options.cancelLabel ?? copy.common.cancel, kind: "soft" },
    ],
  });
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
  toggle: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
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
