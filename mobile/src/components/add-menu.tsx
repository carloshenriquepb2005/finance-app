import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { entry } from "../i18n/entry";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { BottomSheet } from "./bottom-sheet";

type Option = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint: string;
  href: Href;
  tone: "danger" | "success" | "primary";
};

const options: Option[] = [
  {
    icon: "arrow-down-circle-outline",
    label: entry.menu.expense,
    hint: entry.menu.expenseHint,
    href: { pathname: "/new-entry", params: { kind: "EXPENSE" } },
    tone: "danger",
  },
  {
    icon: "arrow-up-circle-outline",
    label: entry.menu.income,
    hint: entry.menu.incomeHint,
    href: { pathname: "/new-entry", params: { kind: "INCOME" } },
    tone: "success",
  },
  {
    icon: "wallet-outline",
    label: entry.menu.saving,
    hint: entry.menu.savingHint,
    href: { pathname: "/new-entry", params: { kind: "SAVING" } },
    tone: "primary",
  },
  {
    icon: "swap-horizontal-outline",
    label: entry.menu.transfer,
    hint: entry.menu.transferHint,
    href: { pathname: "/new-entry", params: { kind: "TRANSFER" } },
    tone: "primary",
  },
  {
    icon: "calendar-outline",
    label: entry.menu.month,
    hint: entry.menu.monthHint,
    href: "/month",
    tone: "primary",
  },
  {
    icon: "document-text-outline",
    label: entry.menu.importer,
    hint: entry.menu.importerHint,
    href: "/import",
    tone: "primary",
  },
  {
    icon: "sparkles-outline",
    label: entry.menu.ai,
    hint: entry.menu.aiHint,
    href: "/ai",
    tone: "primary",
  },
];

/** The "+" menu: every way of adding something, in plain words. */
export function AddMenu({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const tone = {
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    success: { bg: colors.successSoft, fg: colors.success },
    primary: { bg: colors.primarySoft, fg: colors.primary },
  };
  return (
    <BottomSheet visible={visible} title={entry.menu.title} onClose={onClose}>
      {options.map((option) => (
        <Pressable
          key={option.label}
          accessibilityRole="button"
          accessibilityHint={option.hint}
          onPress={() => {
            onClose();
            router.push(option.href);
          }}
          style={[styles.row, { borderBottomColor: colors.border }]}
        >
          <View style={[styles.icon, { backgroundColor: tone[option.tone].bg }]}>
            <Ionicons name={option.icon} size={24} color={tone[option.tone].fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
              {option.label}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
              {option.hint}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: 1,
    paddingVertical: spacing.xs,
  },
  icon: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
