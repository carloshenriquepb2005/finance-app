import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormScroll } from "../src/components/keyboard";
import { LineEditor, type Line } from "../src/components/line-editor";
import { MonthGrid } from "../src/components/month-grid";
import { MoneyInput } from "../src/components/money-input";
import { PaymentPicker } from "../src/components/payment-picker";
import { SAVINGS_KINDS, SPEND_KINDS } from "../src/components/create-resource-sheet";
import { StepHeader } from "../src/components/step-header";
import { useToast } from "../src/components/toast";
import { Button, ErrorText, ToggleRow } from "../src/components/ui";
import { common } from "../src/i18n/common";
import { month as t } from "../src/i18n/month";
import { sheet as sheetCopy } from "../src/i18n/sheet";
import { useAccounts, useCards, useCategories, usePostable } from "../src/services/family";
import {
  invalidateFinance,
  isSavingsAccount,
  saveBatch,
  useSheet,
  type BatchItem,
} from "../src/services/finance";
import { entry } from "../src/i18n/entry";
import { useTheme } from "../src/theme/theme-provider";
import { layout, radius, spacing, touch, typography } from "../src/theme/tokens";
import { formatCurrency, parseMoneyInput, subtractMoney, sumMoney } from "../src/utils/currency";
import {
  defaultDateIn,
  lastDayOf,
  localMonth,
  monthLabel,
  shiftMonth,
} from "../src/utils/date";
import { goBackOr } from "../src/utils/navigation";
import { sheetHome } from "../src/utils/sheet-home";

type CardState = { onlyTotal: boolean; total: string; lines: Line[] };
type Draft = {
  month: string;
  accountId?: string;
  prefilledFor?: string;
  incomes: Line[];
  expenses: Line[];
  cards: Record<string, CardState>;
  savingAmount: string;
  /** Only when it left one of the person's accounts is it taken from "Sobrou". */
  savingHasSource?: boolean;
  savingFrom?: string;
  savingTo?: string;
};

const DRAFT_KEY = "finora.monthDraft";
let counter = 0;
const nextKey = () => `l${Date.now()}-${counter++}`;
const blankLine = (month: string): Line => ({
  key: nextKey(),
  description: "",
  amount: "",
  date: defaultDateIn(month),
  installments: 1,
});
const emptyDraft = (): Draft => ({
  month: localMonth(),
  incomes: [],
  expenses: [],
  cards: {},
  savingAmount: "",
});
const filled = (line: Line) => Number(line.amount) > 0;
/** What a line still needs before the wizard may move on. */
const lineProblem = (line: Line) =>
  line.description.trim().length < 2
    ? t.problems.name
    : !filled(line)
      ? t.problems.amount
      : undefined;
const hasContent = (draft: Draft) =>
  draft.incomes.some(filled) ||
  draft.expenses.some(filled) ||
  Object.values(draft.cards).some(
    (card) => Number(card.total) > 0 || card.lines.some(filled),
  ) ||
  Number(draft.savingAmount) > 0;

/** Same day of the month as before, clamped to the shorter months. */
function sameDayIn(month: string, date: string) {
  const day = Number(date.slice(8, 10)) || 1;
  const last = Number(lastDayOf(month).slice(8, 10));
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export default function MonthWizard() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts("mine");
  const cards = useCards("mine");
  const categories = useCategories();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [resume, setResume] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Steps where the person tried to continue with something missing. */
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const loaded = useRef(false);

  const spend = useMemo(
    () => (accounts.data ?? []).filter((item) => !isSavingsAccount(item)),
    [accounts.data],
  );
  const savings = useMemo(
    () => (accounts.data ?? []).filter(isSavingsAccount),
    [accounts.data],
  );
  /** Where the month's entries go: own accounts plus those shared in the family. */
  const postable = usePostable();
  const postableSpend = useMemo(
    () => postable.accounts.filter((item) => !isSavingsAccount(item)),
    [postable.accounts],
  );
  const cardList = useMemo(() => cards.data ?? [], [cards.data]);
  const expenseCategories = (categories.data ?? []).filter((item) => item.type === "EXPENSE");
  const incomeCategories = (categories.data ?? []).filter((item) => item.type === "INCOME");
  const fallbackCategory = (expenseCategories.find((item) => /outros/i.test(item.name)) ?? expenseCategories[0])?.id;

  // A month that was started and not finished is offered again.
  useEffect(() => {
    void AsyncStorage.getItem(DRAFT_KEY).then((raw) => {
      try {
        const saved = raw ? (JSON.parse(raw) as Draft) : null;
        if (saved && hasContent(saved)) setResume(saved);
      } catch {
        /* a broken draft is simply ignored */
      }
      loaded.current = true;
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (loaded.current && !resume) void AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, resume]);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- pick defaults once the accounts arrive */
    if (!draft.accountId && spend[0]) setDraft((d) => ({ ...d, accountId: spend[0]?.id }));
    if (!draft.savingTo && savings[0]) setDraft((d) => ({ ...d, savingTo: savings[0]?.id }));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [spend, savings, draft.accountId, draft.savingTo]);

  const previous = useSheet(shiftMonth(draft.month, -1), "mine");
  // Last month's lines come pre-filled: the person only confirms the values.
  useEffect(() => {
    const data = previous.data;
    if (!ready || resume || !data || draft.prefilledFor === draft.month) return;
    if (data.month !== shiftMonth(draft.month, -1)) return;
    const copyLine = (row: (typeof data.incomes)[number]): Line => ({
      key: nextKey(),
      description: row.description,
      amount: parseMoneyInput(row.amount),
      date: sameDayIn(draft.month, row.date),
      categoryId: row.categoryId ?? undefined,
      installments: 1,
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill from last month
    setDraft((d) => ({
      ...d,
      prefilledFor: d.month,
      incomes: d.incomes.length ? d.incomes : data.incomes.map(copyLine).slice(0, 10),
      expenses: d.expenses.length ? d.expenses : data.accountRows.map(copyLine).slice(0, 20),
    }));
  }, [previous.data, ready, resume, draft.month, draft.prefilledFor]);

  const steps = useMemo(
    () => ["month", "incomes", "expenses", ...cardList.map((card) => `card:${card.id}`), "saving", "review"],
    [cardList],
  );
  const current = steps[Math.min(step, steps.length - 1)] ?? "month";
  const stepLabel = t.step(step + 1, steps.length);
  const patch = (next: Partial<Draft>) => setDraft((d) => ({ ...d, ...next }));
  const updateLines = (field: "incomes" | "expenses", key: string, change: Partial<Line> | null) =>
    setDraft((d) => ({
      ...d,
      [field]: change
        ? d[field].map((line) => (line.key === key ? { ...line, ...change } : line))
        : d[field].filter((line) => line.key !== key),
    }));
  const cardState = (id: string): CardState =>
    draft.cards[id] ?? { onlyTotal: false, total: "", lines: [] };
  const patchCard = (id: string, change: Partial<CardState>) =>
    setDraft((d) => ({
      ...d,
      cards: { ...d.cards, [id]: { ...(d.cards[id] ?? { onlyTotal: false, total: "", lines: [] }), ...change } },
    }));

  const built = useMemo(() => {
    const items: BatchItem[] = [];
    const labels: string[] = [];
    const accountId = draft.accountId;
    if (accountId) {
      for (const line of draft.incomes.filter(filled)) {
        items.push({ kind: "INCOME", accountId, categoryId: line.categoryId, amount: line.amount, description: line.description.trim() || "Entrada", transactionDate: line.date, status: "PAID" });
        labels.push(line.description.trim() || "Entrada");
      }
      for (const line of draft.expenses.filter(filled)) {
        items.push({ kind: "EXPENSE", accountId, categoryId: line.categoryId, amount: line.amount, description: line.description.trim() || "Gasto", transactionDate: line.date, status: "PAID" });
        labels.push(line.description.trim() || "Gasto");
      }
    }
    for (const card of cardList) {
      const state = draft.cards[card.id];
      if (!state || !fallbackCategory) continue;
      if (state.onlyTotal) {
        if (Number(state.total) > 0) {
          const description = t.card.totalDescription(monthLabel(draft.month));
          items.push({ kind: "CARD_PURCHASE", creditCardId: card.id, categoryId: fallbackCategory, totalAmount: state.total, installmentCount: 1, description, purchaseDate: defaultDateIn(draft.month) });
          labels.push(`${card.name}: ${description}`);
        }
        continue;
      }
      for (const line of state.lines.filter(filled)) {
        const description = line.description.trim() || "Compra";
        items.push({ kind: "CARD_PURCHASE", creditCardId: card.id, categoryId: line.categoryId ?? fallbackCategory, totalAmount: line.amount, installmentCount: line.installments, description, purchaseDate: line.date });
        labels.push(`${card.name}: ${description}`);
      }
    }
    const source = draft.savingHasSource ? draft.savingFrom : undefined;
    if (Number(draft.savingAmount) > 0 && draft.savingTo && (source || !draft.savingHasSource)) {
      items.push({ kind: "SAVING", sourceAccountId: source, destinationAccountId: draft.savingTo, amount: draft.savingAmount, transactionDate: defaultDateIn(draft.month) });
      labels.push(t.saving.title);
    }
    const income = sumMoney(items.flatMap((item) => (item.kind === "INCOME" ? [item.amount] : [])));
    const expense = sumMoney(items.flatMap((item) => item.kind === "EXPENSE" ? [item.amount] : item.kind === "CARD_PURCHASE" ? [item.totalAmount] : []));
    const saved = sumMoney(items.flatMap((item) => (item.kind === "SAVING" ? [item.amount] : [])));
    const left = source ? subtractMoney(income, expense, saved) : subtractMoney(income, expense);
    return { items, labels, income, expense, saved, left, external: source || !Number(saved) ? null : saved };
  }, [draft, cardList, fallbackCategory]);

  const saveAll = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await saveBatch(built.items);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await AsyncStorage.removeItem(DRAFT_KEY);
      await invalidateFinance(client);
      toast(t.review.saved(result.created));
      sheetHome.request();
      router.replace("/(tabs)/sheet");
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : common.genericError;
      const line = /^Linha (\d+)/.exec(message);
      const label = line ? built.labels[Number(line[1]) - 1] : undefined;
      setError(`${t.review.failed}\n${label ? `${label}: ` : ""}${message}`);
    } finally {
      setSaving(false);
    }
  };

  const back = () => (step === 0 ? goBackOr("/(tabs)") : setStep(step - 1));
  const lastStep = step >= steps.length - 1;

  /** Why the current step cannot move on yet, or null when it can. */
  const blocker = (() => {
    if (current === "incomes" || current === "expenses") {
      if (!draft.accountId) return t.problems.account;
      if (!draft[current].length) return t.problems.empty;
      return draft[current].some(lineProblem) ? t.problems.lines : null;
    }
    if (current.startsWith("card:")) {
      const state = cardState(current.slice(5));
      if (state.onlyTotal) return Number(state.total) > 0 ? null : t.problems.total;
      if (!state.lines.length) return t.problems.empty;
      return state.lines.some(lineProblem) ? t.problems.lines : null;
    }
    if (current === "saving") {
      if (!(Number(draft.savingAmount) > 0)) return t.problems.savingEmpty;
      if (!draft.savingTo) return t.problems.savingTo;
      return draft.savingHasSource && !draft.savingFrom ? t.problems.savingFrom : null;
    }
    return null;
  })();
  const showProblems = Boolean(tried[current]);
  const next = () => {
    if (blocker) {
      setTried((all) => ({ ...all, [current]: true }));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setStep(step + 1);
  };
  /** "Pular": incomplete lines of this step are dropped, complete ones stay. */
  const skip = () => {
    if (current === "incomes" || current === "expenses")
      patch({ [current]: draft[current].filter((line) => !lineProblem(line)) });
    else if (current.startsWith("card:")) {
      const id = current.slice(5);
      const state = cardState(id);
      patchCard(id, state.onlyTotal ? { total: "" } : { lines: state.lines.filter((line) => !lineProblem(line)) });
    } else if (current === "saving") patch({ savingAmount: "" });
    setStep(step + 1);
  };

  const stepBody = () => {
    if (current === "month")
      return (
        <View style={{ gap: spacing.lg }}>
          <StepHeader stepLabel={stepLabel} current={step + 1} total={steps.length} title={t.chooseMonth} hint={t.chooseMonthHint} />
          <MonthGrid value={draft.month} onChange={(month) => patch({ month, prefilledFor: undefined })} />
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontWeight: "800", fontSize: typography.title, textAlign: "center" }}>
            {monthLabel(draft.month)}
          </Text>
        </View>
      );
    if (current === "incomes" || current === "expenses") {
      const field = current;
      const income = field === "incomes";
      const text = income ? t.incomes : t.expenses;
      return (
        <View style={{ gap: spacing.lg }}>
          <StepHeader stepLabel={stepLabel} current={step + 1} total={steps.length} title={text.title} hint={text.hint} tone={income ? "success" : "danger"} />
          <PaymentPicker label={text.account} accounts={postableSpend} cards={[]} allowCards={false} creatable={SPEND_KINDS} value={draft.accountId ? { kind: "account", id: draft.accountId } : null} onChange={(choice) => patch({ accountId: choice.id })} />
          {draft[field].map((line, index) => (
            <LineEditor
              key={line.key}
              line={line}
              index={index}
              label={text.nameLabel}
              placeholder={text.namePlaceholder}
              categories={income ? incomeCategories : expenseCategories}
              hint={draft.prefilledFor && line.description && income ? t.incomes.same : undefined}
              tone={income ? "success" : "danger"}
              problem={showProblems ? lineProblem(line) : undefined}
              onChange={(change) => updateLines(field, line.key, change)}
              onRemove={() => updateLines(field, line.key, null)}
            />
          ))}
          <Button variant={income ? "success" : "danger"} label={`+ ${text.add}`} onPress={() => patch({ [field]: [...draft[field], blankLine(draft.month)] })} />
        </View>
      );
    }
    if (current.startsWith("card:")) {
      const id = current.slice(5);
      const card = cardList.find((item) => item.id === id);
      const state = cardState(id);
      return (
        <View style={{ gap: spacing.lg }}>
          <StepHeader stepLabel={stepLabel} current={step + 1} total={steps.length} title={t.card.title(card?.name ?? "")} hint={t.card.hint} tone="danger" />
          {state.onlyTotal ? (
            <MoneyInput label={t.card.totalLabel} value={state.total} onChange={(total) => patchCard(id, { total })} />
          ) : (
            <>
              {state.lines.map((line, index) => (
                <LineEditor
                  key={line.key}
                  line={line}
                  index={index}
                  label={t.card.nameLabel}
                  placeholder={t.card.namePlaceholder}
                  categories={expenseCategories}
                  withInstallments
                  tone="danger"
                  problem={showProblems ? lineProblem(line) : undefined}
                  onChange={(change) => patchCard(id, { lines: state.lines.map((item) => (item.key === line.key ? { ...item, ...change } : item)) })}
                  onRemove={() => patchCard(id, { lines: state.lines.filter((item) => item.key !== line.key) })}
                />
              ))}
              <Button variant="soft" label={t.card.add} onPress={() => patchCard(id, { lines: [...state.lines, blankLine(draft.month)] })} />
            </>
          )}
          <Pressable accessibilityRole="button" onPress={() => patchCard(id, { onlyTotal: !state.onlyTotal })} style={{ minHeight: touch.min, justifyContent: "center" }}>
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
              {state.onlyTotal ? t.card.add : t.card.onlyTotal}
            </Text>
          </Pressable>
        </View>
      );
    }
    if (current === "saving")
      return (
        <View style={{ gap: spacing.lg }}>
          <StepHeader stepLabel={stepLabel} current={step + 1} total={steps.length} title={t.saving.title} hint={t.saving.hint} />
          <MoneyInput label={t.saving.amount} value={draft.savingAmount} onChange={(savingAmount) => patch({ savingAmount })} />
          {savings.length ? null : (
            <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{entry.noSavings}</Text>
          )}
          <PaymentPicker label={t.saving.to} accounts={savings} cards={[]} allowCards={false} creatable={SAVINGS_KINDS} value={draft.savingTo ? { kind: "account", id: draft.savingTo } : null} onChange={(choice) => patch({ savingTo: choice.id })} />
          <ToggleRow label={entry.savingHasSource} hint={entry.savingHasSourceHint} value={Boolean(draft.savingHasSource)} onChange={(savingHasSource) => patch({ savingHasSource })} />
          {draft.savingHasSource ? (
            <PaymentPicker label={t.saving.from} accounts={spend} cards={[]} allowCards={false} creatable={SPEND_KINDS} value={draft.savingFrom ? { kind: "account", id: draft.savingFrom } : null} onChange={(choice) => patch({ savingFrom: choice.id })} />
          ) : null}
          <Button variant="soft" label={t.saving.none} onPress={() => { patch({ savingAmount: "" }); setStep(step + 1); }} />
        </View>
      );
    return (
      <View style={{ gap: spacing.lg }}>
        <StepHeader stepLabel={stepLabel} current={step + 1} total={steps.length} title={t.review.title} hint={t.review.hint} />
        {built.items.length ? (
          <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {[
              ["Entrou", built.income, colors.success],
              ["Gastou", built.expense, colors.danger],
              ["Guardou", built.saved, colors.primary],
              ["Sobrou", built.left, built.left.startsWith("-") ? colors.danger : colors.text],
            ].map(([label, value, color]) => (
              <View key={String(label)} style={styles.summaryRow}>
                <Text style={{ color: colors.text, fontSize: typography.body, fontWeight: "700" }}>{label}</Text>
                <Text style={{ color: String(color), fontSize: typography.title, fontWeight: "800" }}>{formatCurrency(String(value))}</Text>
              </View>
            ))}
            {built.external ? (
              <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
                {sheetCopy.externalNote(formatCurrency(built.external))}
              </Text>
            ) : null}
            <Text style={{ color: colors.textMuted, fontSize: typography.label }}>
              {t.review.count(built.items.length)}
            </Text>
          </View>
        ) : (
          <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{t.review.empty}</Text>
        )}
        <ErrorText error={error} />
      </View>
    );
  };

  if (resume)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.content, { gap: spacing.lg, paddingTop: spacing.xxl }]}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: "800", fontSize: typography.headline }}>{t.draftFound}</Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.body }}>{monthLabel(resume.month)}</Text>
          <Button label={t.continueDraft} onPress={() => { setDraft(resume); setResume(null); setStep(1); }} />
          <Button variant="soft" label={t.discardDraft} onPress={() => { void AsyncStorage.removeItem(DRAFT_KEY); setResume(null); }} />
        </View>
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <FormScroll contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={{ color: colors.textMuted, fontSize: typography.label, fontWeight: "800" }}>{t.title}</Text>
        {stepBody()}
      </FormScroll>
      <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <View style={styles.footerInner}>
          {showProblems && blocker ? (
            <Text accessibilityRole="alert" style={{ color: colors.danger, fontWeight: "700", fontSize: typography.label }}>
              {blocker}
            </Text>
          ) : null}
          {lastStep ? (
            <Button label={saving ? common.saving : t.review.saveAll} disabled={saving || !built.items.length} onPress={() => void saveAll()} />
          ) : (
            <Button label={common.next} onPress={next} />
          )}
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button variant="soft" label={common.back} onPress={back} /></View>
            {!lastStep && current !== "month" ? <View style={{ flex: 1 }}><Button variant="soft" label={common.skip} onPress={skip} /></View> : null}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
  monthRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  arrow: { width: touch.min + 8, height: touch.min + 8, borderRadius: radius.lg, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  summary: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  footer: { borderTopWidth: 1, padding: spacing.lg },
  footerInner: { gap: spacing.sm, width: "100%", maxWidth: layout.formMaxWidth, alignSelf: "center" },
  row: { flexDirection: "row", gap: spacing.sm },
});
