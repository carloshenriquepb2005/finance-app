import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { common } from "../i18n/common";
import { reminders as t } from "../i18n/reminders";
import { api } from "../services/api";
import { invalidateFinance } from "../services/finance";
import {
  cancelPaymentReminder,
  listenToReminders,
  type ReminderAction,
} from "../services/reminders";
import { demoMode } from "../services/supabase";
import { formatCurrency } from "../utils/currency";
import { formatDate, localDate } from "../utils/date";
import { showDialog } from "./dialog";
import { useToast } from "./toast";

type Awaiting = {
  id: string;
  description: string;
  amount: string;
  dueDate: string;
};

/**
 * "Vou pagar" follow-up: when the planned day comes, asks whether each entry
 * was paid (it becomes paid and moves the balance) or should be cancelled.
 * Also answers the buttons of the reminder notification.
 */
export function PaymentConfirmations() {
  const client = useQueryClient();
  const toast = useToast();
  const [later, setLater] = useState<Set<string>>(new Set());
  const asked = useRef<string | null>(null);
  const query = useQuery({
    queryKey: ["awaiting-confirmation"],
    enabled: !demoMode,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: () =>
      api<Awaiting[]>(`/transactions/awaiting-confirmation?today=${localDate()}`),
  });

  const settle = useCallback(
    async (id: string, action: ReminderAction) => {
      try {
        await api(`/transactions/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: action === "PAID" ? "PAID" : "CANCELLED" }),
        });
        await cancelPaymentReminder(id);
        toast(action === "PAID" ? t.confirmedPaid : t.cancelled);
        await invalidateFinance(client);
      } catch (error) {
        toast(error instanceof Error ? error.message : common.genericError);
      } finally {
        await client.invalidateQueries({ queryKey: ["awaiting-confirmation"] });
      }
    },
    [client, toast],
  );

  // Buttons on the notification answer directly; a plain tap opens the question.
  useEffect(() => {
    let stop: (() => void) | undefined;
    void listenToReminders((id, action) => {
      if (action) void settle(id, action);
      else {
        asked.current = null;
        setLater((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        void client.invalidateQueries({ queryKey: ["awaiting-confirmation"] });
      }
    })
      .then((unsubscribe) => {
        stop = unsubscribe;
      })
      .catch(() => undefined);
    return () => stop?.();
  }, [client, settle]);

  useEffect(() => {
    const item = query.data?.find((entry) => !later.has(entry.id));
    if (!item || asked.current === item.id) return;
    asked.current = item.id;
    const remindLater = () => setLater((current) => new Set(current).add(item.id));
    showDialog({
      title: t.dialogTitle,
      message: t.dialogMessage(
        item.description,
        formatCurrency(item.amount),
        formatDate(item.dueDate),
      ),
      tone: "warning",
      icon: "calendar-outline",
      actions: [
        { label: t.paid, onPress: () => void settle(item.id, "PAID") },
        { label: t.cancel, kind: "soft", onPress: () => void settle(item.id, "CANCEL") },
        { label: t.later, kind: "plain", onPress: remindLater },
      ],
      onDismiss: remindLater,
    });
  }, [query.data, later, settle]);

  return null;
}
