import type { PropsWithChildren } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, typography } from "../theme/tokens";
import { common } from "../i18n/common";

export function BottomSheet({
  visible,
  title,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel={common.close}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
      >
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          onPress={() => undefined}
        >
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.close}
          >
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
              {common.close}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: "85%",
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  title: {
    fontSize: typography.title,
    fontWeight: "800",
    marginBottom: spacing.sm,
  },
  close: { alignItems: "center", paddingTop: spacing.md, minHeight: 48, justifyContent: "center" },
});
