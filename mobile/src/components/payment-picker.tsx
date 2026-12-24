import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { entry } from "../i18n/entry";
import { resources } from "../i18n/resources";
import type { AccountItem, CardItem } from "../services/family";
import type { PaymentChoice } from "../services/finance";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import {
  ACCOUNT_KINDS,
  CreateResourceSheet,
  type ResourceKind,
} from "./create-resource-sheet";

/**
 * "Como pagou?": bank accounts, cash and credit cards in one place. A "+"
 * at the end of each group creates a new one (with its own name) and
 * selects it right away.
 */
export function PaymentPicker({
  label,
  accounts,
  cards,
  value,
  onChange,
  allowCards = true,
  creatable,
}: {
  label: string;
  accounts: AccountItem[];
  cards: CardItem[];
  value: PaymentChoice | null;
  onChange: (value: PaymentChoice) => void;
  allowCards?: boolean;
  /** Kinds the "+" may create. Default: every account kind, plus cards when allowed. */
  creatable?: ResourceKind[] | false;
}) {
  const { colors } = useTheme();
  const [creating, setCreating] = useState<ResourceKind[] | null>(null);
  const kinds =
    creatable === false
      ? []
      : (creatable ?? [...ACCOUNT_KINDS, ...(allowCards ? (["CARD"] as const) : [])]);
  const accountKinds = kinds.filter((kind) => kind !== "CARD");
  const cardKinds = allowCards && kinds.includes("CARD") ? (["CARD"] as ResourceKind[]) : [];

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
  const plus = (group: ResourceKind[]) =>
    group.length ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resources.createLabel}
        onPress={() => setCreating(group)}
        style={[styles.option, styles.plus, { borderColor: colors.primary }]}
      >
        <View style={styles.optionRow}>
          <Ionicons name="add" size={20} color={colors.primary} />
          <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
            {resources.newShort}
          </Text>
        </View>
      </Pressable>
    ) : null;

  const showAccounts = accounts.length > 0 || accountKinds.length > 0;
  const showCards = allowCards && (cards.length > 0 || cardKinds.length > 0);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {showAccounts ? (
        <>
          <Text style={[styles.group, { color: colors.textMuted }]}>
            {entry.accountsGroup}
          </Text>
          <View style={styles.row}>
            {accounts.map((item) =>
              option("account", item.id, item.name, item.sharedBy),
            )}
            {plus(accountKinds)}
          </View>
        </>
      ) : null}
      {showCards ? (
        <>
          <Text style={[styles.group, { color: colors.textMuted }]}>
            {entry.cardsGroup}
          </Text>
          <View style={styles.row}>
            {cards.map((item) => option("card", item.id, item.name, item.sharedBy))}
            {plus(cardKinds)}
          </View>
        </>
      ) : null}
      <CreateResourceSheet
        visible={creating !== null}
        kinds={creating ?? []}
        onClose={() => setCreating(null)}
        onCreated={(choice) => onChange(choice)}
      />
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
  plus: { borderStyle: "dashed" },
  optionRow: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
});
