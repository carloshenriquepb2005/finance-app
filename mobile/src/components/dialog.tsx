import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { create } from "zustand";
import { common } from "../i18n/common";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";

export type DialogTone = "danger" | "primary" | "success" | "warning";

export type DialogAction = {
  label: string;
  onPress?: () => void;
  /** "primary" is the main, filled button; "plain" is a quiet text button. */
  kind?: "primary" | "soft" | "plain";
};

export type DialogOptions = {
  title: string;
  message?: string;
  tone?: DialogTone;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Main action first. Without actions the dialog just has "Fechar". */
  actions?: DialogAction[];
  /** Runs when the dialog is dismissed by the backdrop or the back button. */
  onDismiss?: () => void;
};

type DialogState = {
  queue: DialogOptions[];
  show: (options: DialogOptions) => void;
  close: () => void;
};

const useDialogStore = create<DialogState>((set) => ({
  queue: [],
  show: (options) => set((state) => ({ queue: [...state.queue, options] })),
  close: () => set((state) => ({ queue: state.queue.slice(1) })),
}));

/** Opens the app's dialog from anywhere (also outside React components). */
export function showDialog(options: DialogOptions) {
  useDialogStore.getState().show(options);
}

const toneIcon: Record<DialogTone, keyof typeof Ionicons.glyphMap> = {
  danger: "trash-outline",
  primary: "help-circle-outline",
  success: "checkmark-circle-outline",
  warning: "alert-circle-outline",
};

/** Mounted once, near the root: shows dialogs one after the other. */
export function DialogHost() {
  const { colors } = useTheme();
  const current = useDialogStore((state) => state.queue[0]);
  const close = useDialogStore((state) => state.close);
  const [scale] = useState(() => new Animated.Value(0.92));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!current) return;
    scale.setValue(0.92);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 7 }),
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [current, opacity, scale]);

  if (!current) return null;
  const tone = current.tone ?? "primary";
  const palette = {
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
  }[tone];
  const actions = current.actions?.length
    ? current.actions
    : [{ label: common.close, kind: "primary" as const }];
  const dismiss = () => {
    close();
    current.onDismiss?.();
  };
  const run = (action: DialogAction) => {
    close();
    action.onPress?.();
  };
  // Side by side when there are two; stacked when there are more.
  const row = actions.length === 2;
  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <Animated.View style={[styles.backdrop, { backgroundColor: colors.overlay, opacity }]}>
        <Pressable
          accessibilityLabel={common.close}
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              shadowColor: colors.shadow,
              transform: [{ scale }],
            },
          ]}
        >
          <View style={[styles.icon, { backgroundColor: palette.bg }]}>
            <Ionicons name={current.icon ?? toneIcon[tone]} size={30} color={palette.fg} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {current.title}
          </Text>
          {current.message ? (
            <Text style={[styles.message, { color: colors.textMuted }]}>
              {current.message}
            </Text>
          ) : null}
          <View style={[styles.actions, row && styles.actionsRow]}>
            {(row ? [...actions].reverse() : actions).map((action) => {
              const kind = action.kind ?? "primary";
              const filled = kind === "primary";
              const background = filled
                ? palette.fg
                : kind === "soft"
                  ? colors.background
                  : "transparent";
              return (
                <Pressable
                  key={action.label}
                  accessibilityRole="button"
                  onPress={() => run(action)}
                  style={({ pressed }) => [
                    styles.button,
                    row && { flex: 1 },
                    {
                      backgroundColor: background,
                      borderColor: kind === "soft" ? colors.border : "transparent",
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: filled ? colors.onPrimary : kind === "soft" ? colors.text : colors.textMuted,
                      fontWeight: "800",
                      fontSize: typography.body,
                    }}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  card: {
    width: "100%",
    maxWidth: 400,
    borderRadius: radius.xl + 4,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: { fontSize: typography.title, fontWeight: "800", textAlign: "center" },
  message: { fontSize: typography.body, textAlign: "center", lineHeight: 22 },
  actions: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.md },
  actionsRow: { flexDirection: "row" },
  button: {
    minHeight: touch.min,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
});
