import type { PropsWithChildren, ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, typography } from "../theme/tokens";
import { common } from "../i18n/common";

/**
 * Slides up from the bottom. `footer` stays pinned under the scrolling body,
 * so the main action (e.g. "Salvar") is always on screen.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  footer,
  children,
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  footer?: ReactNode;
}>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {/* Backdrop and sheet are siblings: wrapping the ScrollView in a
            Pressable made both fight for the touch and the scroll stuttered. */}
        <View style={styles.root}>
          <Pressable
            accessibilityLabel={common.close}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={onClose}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                paddingBottom: spacing.md + insets.bottom,
              },
            ]}
          >
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <ScrollView
              style={styles.body}
              contentContainerStyle={{ paddingBottom: spacing.xs }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
            >
              {children}
            </ScrollView>
            {footer ? (
              <View style={[styles.footer, { borderTopColor: colors.border }]}>
                {footer}
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={styles.close}
            >
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
                {common.close}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: "90%",
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  body: { flexGrow: 0, flexShrink: 1 },
  title: {
    fontSize: typography.title,
    fontWeight: "800",
    marginBottom: spacing.sm,
  },
  footer: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1 },
  close: { alignItems: "center", paddingTop: spacing.xs, minHeight: 44, justifyContent: "center" },
});
