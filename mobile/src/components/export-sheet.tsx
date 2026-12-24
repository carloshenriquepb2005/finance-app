import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { exportCopy as t } from "../i18n/export";
import { apiFile } from "../services/api";
import {
  useCategories,
  useFamily,
  usePostable,
  type Scope,
} from "../services/family";
import { saveFile } from "../services/files";
import { demoMode } from "../services/supabase";
import { useTheme } from "../theme/theme-provider";
import { spacing, touch, typography } from "../theme/tokens";
import { formatDate, monthLabel } from "../utils/date";
import {
  periodProblem,
  presetPeriod,
  type Period,
  type PeriodPreset,
} from "../utils/export-period";
import { BottomSheet } from "./bottom-sheet";
import { DateField } from "./date-field";
import { Segmented } from "./segmented";
import { useToast } from "./toast";
import { Button, Chips, ErrorText } from "./ui";

type Format = "pdf" | "csv";
type Kind = "all" | "EXPENSE" | "INCOME";
type Status = "all" | "PAID" | "PENDING";
const PRESETS: PeriodPreset[] = [
  "sheetMonth",
  "previousMonth",
  "last3",
  "last6",
  "last12",
  "thisYear",
  "custom",
];

/**
 * Export from the month sheet: a PDF report with charts or a CSV, for a
 * chosen period and filters.
 */
export function ExportSheet({
  visible,
  onClose,
  month,
  scope: initialScope = "mine",
}: {
  visible: boolean;
  onClose: () => void;
  /** "YYYY-MM" open in the sheet; presets are counted from it. */
  month: string;
  scope?: Scope;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const family = useFamily();
  const postable = usePostable();
  const categories = useCategories();
  const [format, setFormat] = useState<Format>("pdf");
  const [preset, setPreset] = useState<PeriodPreset>("sheetMonth");
  const [custom, setCustom] = useState<Period>(() => presetPeriod("sheetMonth", month));
  const [scope, setScope] = useState<Scope>(initialScope);
  const [kind, setKind] = useState<Kind>("all");
  const [status, setStatus] = useState<Status>("all");
  const [where, setWhere] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each opening starts from the month and view open in the sheet.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setPreset("sheetMonth");
      setCustom(presetPeriod("sheetMonth", month));
      setScope(initialScope);
      setError(null);
    }
  }

  const period = preset === "custom" ? custom : presetPeriod(preset, month);
  const problem = periodProblem(period);
  const hasFamily = Boolean(family.data?.family);
  const categoryOptions = (categories.data ?? []).filter((item) =>
    kind === "all" ? true : item.type === kind,
  );

  const run = async () => {
    if (problem) return;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ from: period.from, to: period.to, scope });
      if (kind !== "all") params.set("type", kind);
      if (status !== "all") params.set("status", status);
      if (where?.startsWith("account:")) params.set("accountId", where.slice(8));
      if (where?.startsWith("card:")) params.set("creditCardId", where.slice(5));
      if (categoryId) params.set("categoryId", categoryId);
      const path = format === "pdf" ? "/exports/report.pdf" : "/exports/transactions.csv";
      const bytes = await apiFile(`${path}?${params.toString()}`);
      const name = `finora-${period.from}-a-${period.to}.${format}`;
      await saveFile(
        bytes,
        name,
        format === "pdf" ? "application/pdf" : "text/csv",
        t.shareTitle[format],
      );
      toast(t.done[format]);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const label = (text: string) => (
    <Text style={{ color: colors.text, fontWeight: "700", fontSize: typography.label }}>
      {text}
    </Text>
  );

  return (
    <BottomSheet
      visible={visible}
      title={t.title}
      onClose={onClose}
      footer={
        <Button
          label={busy ? t.generating : t.generate[format]}
          disabled={busy || Boolean(problem) || demoMode}
          onPress={() => void run()}
        />
      }
    >
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          {label(t.format)}
          <Segmented
            label={t.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "pdf", label: t.formats.pdf },
              { value: "csv", label: t.formats.csv },
            ]}
          />
          <Text style={{ color: colors.textMuted, fontSize: typography.caption }}>
            {format === "pdf" ? t.pdfHint : t.csvHint}
          </Text>
        </View>

        <Chips
          label={t.period}
          options={PRESETS.map((value) => ({
            value,
            label: value === "sheetMonth" ? t.presets.sheetMonth(monthLabel(month)) : t.presets[value],
          }))}
          selected={[preset]}
          onToggle={(value) => {
            const next = value as PeriodPreset;
            if (next === "custom" && preset !== "custom") setCustom(period);
            setPreset(next);
          }}
        />
        {preset === "custom" ? (
          <View style={{ gap: spacing.sm }}>
            <DateField label={t.from} value={custom.from} onChange={(from) => setCustom({ ...custom, from })} />
            <DateField label={t.to} value={custom.to} onChange={(to) => setCustom({ ...custom, to })} />
          </View>
        ) : null}
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: problem ? colors.danger : colors.primary, fontWeight: "700", fontSize: typography.label }}
        >
          {problem ? t.problems[problem] : t.range(formatDate(period.from), formatDate(period.to))}
        </Text>

        {hasFamily ? (
          <View style={{ gap: spacing.xs }}>
            {label(t.whose)}
            <Segmented
              label={t.whose}
              value={scope}
              onChange={setScope}
              options={[
                { value: "mine", label: t.mine },
                { value: "family", label: t.family },
              ]}
            />
          </View>
        ) : null}

        <View style={{ gap: spacing.xs }}>
          {label(t.kind)}
          <Segmented
            label={t.kind}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setCategoryId(null);
            }}
            options={[
              { value: "all", label: t.kinds.all },
              { value: "EXPENSE", label: t.kinds.EXPENSE, tone: "danger" },
              { value: "INCOME", label: t.kinds.INCOME, tone: "success" },
            ]}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: more }}
          onPress={() => setMore((value) => !value)}
          style={{ minHeight: touch.min - 8, flexDirection: "row", alignItems: "center", gap: spacing.xs }}
        >
          <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
            {more ? t.lessFilters : t.moreFilters}
          </Text>
          <Ionicons name={more ? "chevron-up" : "chevron-down"} size={18} color={colors.primary} />
        </Pressable>
        {more ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ gap: spacing.xs }}>
              {label(t.status)}
              <Segmented
                label={t.status}
                value={status}
                onChange={setStatus}
                options={[
                  { value: "all", label: t.statuses.all },
                  { value: "PAID", label: t.statuses.PAID },
                  { value: "PENDING", label: t.statuses.PENDING },
                ]}
              />
            </View>
            <Chips
              label={t.where}
              options={[
                { value: "", label: t.any },
                ...postable.accounts.map((item) => ({ value: `account:${item.id}`, label: item.name })),
                ...(kind === "INCOME"
                  ? []
                  : postable.cards.map((item) => ({ value: `card:${item.id}`, label: t.card(item.name) }))),
              ]}
              selected={[where ?? ""]}
              onToggle={(value) => setWhere(value || null)}
            />
            <Chips
              label={t.category}
              options={[
                { value: "", label: t.any },
                ...categoryOptions.map((item) => ({ value: item.id, label: item.name })),
              ]}
              selected={[categoryId ?? ""]}
              onToggle={(value) => setCategoryId(value || null)}
            />
          </View>
        ) : null}
        {demoMode ? (
          <Text style={{ color: colors.warning, fontSize: typography.label }}>{t.demo}</Text>
        ) : null}
        <ErrorText error={error} />
      </View>
    </BottomSheet>
  );
}
