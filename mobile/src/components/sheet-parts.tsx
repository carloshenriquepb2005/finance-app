import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { common } from "../i18n/common";
import { entry } from "../i18n/entry";
import { sheet as copy } from "../i18n/sheet";
import type { CategoryItem } from "../services/family";
import type { SheetKind, SheetRow } from "../services/finance";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";
import { formatCurrency, MONEY_MAX_TEXT, subtractMoney, sumMoney } from "../utils/currency";
import { formatDay, isRealDate, localDate } from "../utils/date";
import { BottomSheet } from "./bottom-sheet";
import { CategoryPicker } from "./category-picker";
import { DateField } from "./date-field";
import { MoneyInput, useMoneyMask } from "./money-input";
import { DESCRIPTION_MAX_LENGTH } from "../constants/limits";
import { Segmented } from "./segmented";
import { Stepper } from "./stepper";
import { Button, DescriptionField } from "./ui";

/** Everything the editor needs to save one line, whatever its kind. */
export type Draft = {
  key: string;
  id?: string;
  kind: SheetKind;
  description: string;
  /** Card purchases: the whole purchase, not one installment. */
  amount: string;
  date: string;
  categoryId?: string;
  status: "PAID" | "PENDING";
  /** "Vou pagar": the day the person plans to pay. */
  dueDate?: string;
  accountId?: string;
  creditCardId?: string;
  installments: number;
  purchaseId?: string;
  transferGroupId?: string;
  readOnly: boolean;
  locked: boolean;
};

export function draftFromRow(row: SheetRow): Draft {
  const purchase = row.purchase;
  return {
    key: row.id,
    id: row.id,
    kind: row.kind,
    description: purchase?.description ?? row.description,
    amount: purchase?.totalAmount ?? row.amount,
    date: purchase?.purchaseDate ?? row.date,
    categoryId: row.categoryId ?? undefined,
    status: row.status === "PENDING" ? "PENDING" : "PAID",
    dueDate: row.dueDate ?? undefined,
    accountId: row.accountId ?? undefined,
    creditCardId: row.creditCardId ?? undefined,
    installments: purchase?.installmentCount ?? 1,
    purchaseId: purchase?.id,
    transferGroupId: row.transferGroupId ?? undefined,
    readOnly: !row.editable,
    locked: row.locked,
  };
}

export type RowState = "saving" | "saved" | "error" | undefined;

function StateLabel({ state }: { state: RowState }) {
  const { colors } = useTheme();
  if (!state) return null;
  const text =
    state === "saving"
      ? copy.saving
      : state === "saved"
        ? copy.savedOk
        : copy.rowError;
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{
        fontSize: typography.caption,
        fontWeight: "700",
        color:
          state === "error"
            ? colors.danger
            : state === "saved"
              ? colors.success
              : colors.textMuted,
      }}
    >
      {text}
    </Text>
  );
}

export function Totals({ rows }: { rows: Record<string, SheetRow[]> }) {
  const { colors } = useTheme();
  const income = sumMoney((rows.incomes ?? []).map((row) => row.amount));
  const expense = sumMoney(
    [...(rows.accountRows ?? []), ...(rows.cardRows ?? [])].map(
      (row) => row.amount,
    ),
  );
  const saved = sumMoney((rows.savings ?? []).map((row) => row.amount));
  const left = subtractMoney(income, expense, saved);
  const tiles: { label: string; value: string; color: string }[] = [
    { label: copy.totals.income, value: income, color: colors.success },
    { label: copy.totals.expense, value: expense, color: colors.danger },
    { label: copy.totals.saved, value: saved, color: colors.primary },
    {
      label: copy.totals.remaining,
      value: left,
      color: left.startsWith("-") ? colors.danger : colors.text,
    },
  ];
  return (
    <View
      accessibilityRole="summary"
      style={[
        styles.totals,
        { backgroundColor: colors.surface, borderTopColor: colors.border },
      ]}
    >
      {tiles.map((tile, index) => (
        <View key={tile.label} style={styles.tileWrap}>
          {index > 0 ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[styles.divider, { backgroundColor: colors.border }]}
            />
          ) : null}
          <View style={styles.tile}>
            <Text style={{ color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" }}>
              {tile.label}
            </Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ color: tile.color, fontWeight: "800", fontSize: typography.body }}
            >
              {formatCurrency(tile.value)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  total,
}: {
  title: string;
  subtitle?: string;
  total?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text
          accessibilityRole="header"
          style={{ color: colors.text, fontWeight: "800", fontSize: typography.title }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {total !== undefined ? (
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
          {formatCurrency(total)}
        </Text>
      ) : null}
    </View>
  );
}

/** Phone: one compact card per line; tapping opens the editor. */
export function RowCard({
  row,
  state,
  onPress,
}: {
  row: SheetRow;
  state: RowState;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const locked = !row.editable || row.locked;
  const color =
    row.kind === "INCOME"
      ? colors.success
      : row.kind === "SAVING"
        ? colors.primary
        : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.description}, ${formatCurrency(row.amount)}`}
      accessibilityHint={copy.editTitle}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={2}
          style={{ color: colors.text, fontWeight: "700", fontSize: typography.body }}
        >
          {row.description}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
          {formatDay(row.date)}
          {row.categoryName ? ` · ${row.categoryName}` : ""}
          {row.status === "PENDING"
            ? ` · ${row.dueDate ? copy.payOn(formatDay(row.dueDate)) : copy.paidNo}`
            : ""}
          {row.createdByName
            ? ` · ${copy.postedBy(row.createdByName)}`
            : row.ownerName && !row.editable
              ? ` · ${row.ownerName}`
              : ""}
        </Text>
        <StateLabel state={state} />
      </View>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <Text style={{ color, fontWeight: "800", fontSize: typography.body }}>
          {formatCurrency(row.amount)}
        </Text>
        {locked ? (
          <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
        ) : null}
      </View>
    </Pressable>
  );
}

function Cell({
  value,
  onCommit,
  editable,
  width,
  placeholder,
  label,
  align,
  maxLength,
}: {
  value: string;
  onCommit: (value: string) => void;
  editable: boolean;
  width?: number;
  placeholder?: string;
  label: string;
  align?: "right";
  maxLength?: number;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }
  return (
    <TextInput
      accessibilityLabel={label}
      editable={editable}
      value={text}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      maxLength={maxLength}
      onChangeText={setText}
      onBlur={() => text !== value && onCommit(text)}
      onSubmitEditing={() => text !== value && onCommit(text)}
      style={[
        styles.cell,
        {
          color: colors.text,
          borderColor: colors.border,
          backgroundColor: editable ? colors.surface : colors.background,
          textAlign: align,
        },
        width ? { width } : { flex: 1 },
      ]}
    />
  );
}

/** Amount cell: the comma and cents appear while typing; saves on leave. */
function MoneyCell({
  value,
  onCommit,
  editable,
  label,
}: {
  value: string;
  onCommit: (value: string) => void;
  editable: boolean;
  label: string;
}) {
  const { colors } = useTheme();
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setTyped(value);
  }
  const mask = useMoneyMask(typed, setTyped);
  const commit = () => typed !== value && onCommit(typed);
  return (
    <TextInput
      accessibilityLabel={label}
      editable={editable}
      value={mask.text}
      placeholder="0,00"
      placeholderTextColor={colors.textMuted}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={MONEY_MAX_TEXT}
      onChangeText={mask.onChangeText}
      onBlur={commit}
      onSubmitEditing={commit}
      style={[
        styles.cell,
        {
          color: colors.text,
          borderColor: colors.border,
          backgroundColor: editable ? colors.surface : colors.background,
          textAlign: "right",
          width: 112,
        },
      ]}
    />
  );
}

/** Desktop: a spreadsheet line with cells that save as you leave them. */
export function RowTable({
  row,
  draft,
  state,
  month,
  onChange,
  onOpen,
  onDelete,
}: {
  row: SheetRow | null;
  draft: Draft;
  state: RowState;
  month: string;
  onChange: (patch: Partial<Draft>, commit: boolean) => void;
  onOpen: () => void;
  onDelete: (() => void) | null;
}) {
  const { colors } = useTheme();
  const readOnly = draft.readOnly || draft.locked;
  const multi = draft.installments > 1;
  const card = draft.kind === "CARD_PURCHASE";
  const saving = draft.kind === "SAVING";
  return (
    <View
      style={[styles.tableRow, { borderBottomColor: colors.border }]}
      accessibilityLabel={row?.description ?? copy.newLineHint}
    >
      <Cell
        label={copy.columns.date}
        width={72}
        value={draft.date ? formatDay(draft.date) : ""}
        placeholder="dd/mm"
        editable={!readOnly && !card}
        onCommit={(text) => {
          const [day, mon] = text.split("/");
          const full = `${month.slice(0, 4)}-${(mon ?? month.slice(5)).padStart(2, "0")}-${(day ?? "").padStart(2, "0")}`;
          if (isRealDate(full)) onChange({ date: full }, true);
        }}
      />
      <Cell
        label={copy.columns.description}
        value={draft.description}
        placeholder={copy.newLineHint}
        maxLength={DESCRIPTION_MAX_LENGTH}
        editable={!readOnly}
        onCommit={(text) => onChange({ description: text }, true)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.columns.category}
        onPress={onOpen}
        disabled={draft.readOnly}
        style={[styles.catCell, { borderColor: colors.border }]}
      >
        <Text numberOfLines={1} style={{ color: row?.categoryName ? colors.text : colors.textMuted, fontSize: typography.label }}>
          {row?.categoryName ?? entry.noCategory}
        </Text>
      </Pressable>
      <MoneyCell
        label={copy.columns.amount}
        value={draft.amount}
        editable={!readOnly && !multi}
        onCommit={(amount) => onChange({ amount }, true)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.columns.status}
        disabled={readOnly || card || saving}
        onPress={() =>
          onChange({ status: draft.status === "PAID" ? "PENDING" : "PAID" }, true)
        }
        style={[styles.statusCell, { borderColor: colors.border }]}
      >
        <Text style={{ color: draft.status === "PAID" ? colors.success : colors.warning, fontWeight: "700", fontSize: typography.label }}>
          {card ? (multi ? `${draft.installments}x` : "") : saving ? "" : draft.status === "PAID" ? copy.paidYes : copy.paidNo}
        </Text>
      </Pressable>
      <View style={styles.stateCell}>
        <StateLabel state={state} />
        {readOnly && row ? (
          <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} accessibilityLabel={draft.locked ? copy.locked : copy.readOnly} />
        ) : null}
      </View>
      {onDelete && !draft.readOnly && !draft.locked ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.rowMenu}
          onPress={onDelete}
          style={styles.menuCell}
        >
          <Ionicons name="trash-outline" size={20} color={colors.danger} />
        </Pressable>
      ) : (
        <View style={styles.menuCell} />
      )}
    </View>
  );
}

/** Full editor (used on phones for every line, and on desktop for details). */
export function EditSheet({
  draft,
  visible,
  title,
  categories,
  paymentLabel,
  busy,
  error,
  onClose,
  onSave,
  onDelete,
}: {
  draft: Draft | null;
  visible: boolean;
  title: string;
  categories: CategoryItem[];
  paymentLabel?: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onDelete: (() => void) | null;
}) {
  const { colors } = useTheme();
  const [local, setLocal] = useState<Draft | null>(draft);
  const [seenDraft, setSeenDraft] = useState(draft);
  if (seenDraft !== draft) {
    setSeenDraft(draft);
    setLocal(draft);
  }
  if (!local) return null;
  const card = local.kind === "CARD_PURCHASE";
  const saving = local.kind === "SAVING";
  const disabled = local.readOnly || local.locked;
  const type = local.kind === "INCOME" ? "INCOME" : "EXPENSE";
  const valid =
    Number(local.amount) > 0 &&
    isRealDate(local.date) &&
    (saving || local.description.trim().length >= 2) &&
    (!card || Boolean(local.categoryId));
  const canDelete = Boolean(onDelete) && !local.readOnly && !local.locked;
  const footer =
    !disabled || canDelete ? (
      <>
        {!disabled ? (
          <Button
            label={busy ? common.saving : common.save}
            disabled={!valid || busy}
            onPress={() => onSave(local)}
          />
        ) : null}
        {canDelete && onDelete ? (
          <Button variant="danger" label={copy.deleteRow} onPress={onDelete} />
        ) : null}
      </>
    ) : undefined;
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} footer={footer}>
      <View style={{ gap: spacing.md }}>
        {paymentLabel ? (
          <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
            {paymentLabel}
          </Text>
        ) : null}
        {disabled ? (
          <Text style={{ color: colors.warning, fontSize: typography.label, fontWeight: "700" }}>
            {local.locked ? copy.locked : copy.readOnly}
          </Text>
        ) : null}
        <MoneyInput
          size="normal"
          label={card ? "Valor total" : common.value}
          value={local.amount}
          onChange={(amount) => setLocal({ ...local, amount })}
        />
        <DescriptionField
          label={entry.description}
          value={local.description}
          editable={!disabled}
          onChangeText={(description) => setLocal({ ...local, description })}
        />
        {!saving ? (
          <CategoryPicker
            categories={categories.filter((item) => item.type === type)}
            value={local.categoryId}
            onChange={(categoryId) => setLocal({ ...local, categoryId })}
          />
        ) : null}
        <DateField
          value={local.date}
          onChange={(date) => setLocal({ ...local, date })}
        />
        {card ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: typography.label }}>
              {entry.installments}
            </Text>
            <Stepper
              label={entry.installments}
              value={local.installments}
              onChange={(installments) => setLocal({ ...local, installments })}
              format={entry.installmentsOf}
            />
          </View>
        ) : !saving ? (
          <Segmented
            label={entry.status}
            value={local.status}
            onChange={(status) => setLocal({ ...local, status })}
            options={[
              { value: "PAID", label: common.paid },
              { value: "PENDING", label: common.pending },
            ]}
          />
        ) : null}
        {!card && !saving && local.status === "PENDING" ? (
          <DateField
            mode="future"
            label={entry.payOn}
            hint={entry.payOnHint}
            value={local.dueDate ?? localDate()}
            onChange={(dueDate) => setLocal({ ...local, dueDate })}
          />
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: typography.body }}>
            {error}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  totals: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  tileWrap: { flex: 1, flexDirection: "row", alignItems: "center" },
  tile: { flex: 1, gap: 2, alignItems: "center", paddingHorizontal: spacing.sm },
  divider: { width: 1, alignSelf: "stretch", marginVertical: spacing.xxs },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  card: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  tableRow: {
    minHeight: touch.min + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderBottomWidth: 1,
    paddingVertical: spacing.xxs,
  },
  cell: {
    minHeight: touch.min - 8,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    fontSize: typography.body,
  },
  catCell: {
    width: 150,
    minHeight: touch.min - 8,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
  },
  statusCell: {
    width: 84,
    minHeight: touch.min - 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  stateCell: { width: 110, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  menuCell: { width: touch.min - 8, alignItems: "center", justifyContent: "center" },
});
