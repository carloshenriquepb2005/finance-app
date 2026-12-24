import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { common } from "../i18n/common";
import { entry } from "../i18n/entry";
import type { CategoryItem } from "../services/family";
import { loadRecentCategories } from "../services/finance";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { BottomSheet } from "./bottom-sheet";

const VISIBLE = 8;

/** Eight quick categories (recent first) plus "Ver todas" with search. */
export function CategoryPicker({
  categories,
  value,
  onChange,
  label = entry.category,
}: {
  categories: CategoryItem[];
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const [recent, setRecent] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    void loadRecentCategories().then(setRecent);
  }, []);
  const ordered = useMemo(() => {
    const rank = new Map(recent.map((id, index) => [id, index]));
    return [...categories].sort(
      (a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999),
    );
  }, [categories, recent]);
  const quick = ordered.slice(0, VISIBLE);
  const selected = categories.find((item) => item.id === value);
  const shown =
    selected && !quick.some((item) => item.id === selected.id)
      ? [...quick.slice(0, VISIBLE - 1), selected]
      : quick;
  const filtered = ordered.filter((item) =>
    item.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const chip = (id: string | undefined, name: string) => {
    const active = value === id;
    return (
      <Pressable
        key={id ?? "none"}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => onChange(id)}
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
            color: active ? colors.onPrimary : colors.text,
            fontWeight: "700",
            fontSize: typography.label,
          }}
        >
          {name}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.row}>
        {shown.map((item) => chip(item.id, item.name))}
        {categories.length > VISIBLE ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpen(true)}
            style={[styles.chip, { borderColor: colors.primary }]}
          >
            <Text
              style={{
                color: colors.primary,
                fontWeight: "800",
                fontSize: typography.label,
              }}
            >
              {common.seeAll}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <BottomSheet
        visible={open}
        title={entry.chooseCategory}
        onClose={() => setOpen(false)}
      >
        <TextInput
          accessibilityLabel={entry.searchCategory}
          placeholder={entry.searchCategory}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          style={[
            styles.search,
            { color: colors.text, borderColor: colors.border },
          ]}
        />
        {filtered.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => {
              onChange(item.id);
              setOpen(false);
              setQuery("");
            }}
            style={[styles.item, { borderBottomColor: colors.border }]}
          >
            <Text
              style={{
                color: colors.text,
                fontSize: typography.body,
                fontWeight: item.id === value ? "800" : "500",
              }}
            >
              {item.name}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onChange(undefined);
            setOpen(false);
          }}
          style={styles.item}
        >
          <Text style={{ color: colors.textMuted, fontSize: typography.body }}>
            {entry.noCategory}
          </Text>
        </Pressable>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "700", fontSize: typography.label },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    minHeight: touch.chip,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  search: {
    minHeight: touch.min,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.body,
    marginBottom: spacing.sm,
  },
  item: { minHeight: touch.min, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: "transparent" },
});
