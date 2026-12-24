import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { entry } from "../i18n/entry";
import type { AccountItem, CardItem } from "../services/family";
import type { PaymentChoice } from "../services/finance";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";

/** "Como pagou?": bank accounts, cash and credit cards in one place. */
export function PaymentPicker({
  label,
  accounts,
  cards,
  value,
  onChange,
  allowCards = true,
}: {
  label: string;
  accounts: AccountItem[];
  cards: CardItem[];
  value: PaymentChoice | null;
  onChange: (value: PaymentChoice) => void;
  allowCards?: boolean;
}) {
  const { colors } = useTheme();
  const option = (
    kind: PaymentChoice["kind"],
    id: string,
    name: string,
    sharedBy?: string,
  ) => {
    const active = value?.kind === kind && value.id === id;
    return (
      <Pressable
        key={`${kind}-${id}`}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => onChange({ kind, id })}
        style={[
          styles.option,
          {
            backgroundColor: active ? colors.primary : colors.surface,
            borderColor: active ? colors.primary : colors.border,
          },
        ]}
      >
        <View style={styles.optionRow}>
          {sharedBy ? (
            <Ionicons
              name="people"
              size={16}
              color={active ? colors.onPrimary : colors.primary}
            />
          ) : null}
          <Text
            style={{
              color: active ? colors.onPrimary : colors.text,
              fontWeight: "700",
              fontSize: typography.body,
            }}
          >
            {name}
          </Text>
        </View>
        {sharedBy ? (
          <Text
            style={{
              color: active ? colors.onPrimary : colors.primary,
              fontSize: typography.caption,
              fontWeight: "700",
            }}
          >
            {entry.familyBadge} · {entry.ownedBy(sharedBy)}
          </Text>
        ) : null}
      </Pressable>
    );
  };
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {accounts.length ? (
        <>
          <Text style={[styles.group, { color: colors.textMuted }]}>
            {entry.accountsGroup}
          </Text>
          <View style={styles.row}>
            {accounts.map((item) =>
              option("account", item.id, item.name, item.sharedBy),
            )}
          </View>
        </>
      ) : null}
      {allowCards && cards.length ? (
        <>
          <Text style={[styles.group, { color: colors.textMuted }]}>
            {entry.cardsGroup}
          </Text>
          <View style={styles.row}>
            {cards.map((item) => option("card", item.id, item.name, item.sharedBy))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "700", fontSize: typography.label },
  group: { fontSize: typography.caption, fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  option: {
    minHeight: touch.min,
    justifyContent: "center",
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  optionRow: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
});
