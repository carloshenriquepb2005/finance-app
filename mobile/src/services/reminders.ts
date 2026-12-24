import AsyncStorage from "@react-native-async-storage/async-storage";
import { isRunningInExpoGo } from "expo";
import type { NotificationResponse } from "expo-notifications";
import { Platform } from "react-native";
import { reminders as t } from "../i18n/reminders";
import { formatCurrency } from "../utils/currency";

/** transactionId -> scheduled notification id, to cancel or replace it. */
const STORE_KEY = "finora.paymentReminders";
export const PAYMENT_CATEGORY = "payment-confirmation";
export const PAYMENT_CHANNEL = "financial-reminders";
export type ReminderAction = "PAID" | "CANCEL";

async function loadMap(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(STORE_KEY)) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * expo-notifications, or null where it cannot run: web, and Expo Go on
 * Android (since SDK 53 merely importing the module throws there; it works in
 * a development build or the APK). Without it the app still asks about due
 * payments by itself (PaymentConfirmations).
 */
async function notifications() {
  if (Platform.OS === "web") return null;
  if (Platform.OS === "android" && isRunningInExpoGo()) return null;
  try {
    return await import("expo-notifications");
  } catch {
    return null;
  }
}

let prepared = false;
/** Channel, buttons and foreground display; done once per app run. */
export async function prepareReminders() {
  const Notifications = await notifications();
  if (!Notifications || prepared) return Notifications;
  prepared = true;
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
  });
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync(PAYMENT_CHANNEL, {
      name: t.channel,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  // Both open the app, so the answer is saved even if it was closed.
  await Notifications.setNotificationCategoryAsync(PAYMENT_CATEGORY, [
    { identifier: "PAID", buttonTitle: t.paidAction, options: { opensAppToForeground: true } },
    {
      identifier: "CANCEL",
      buttonTitle: t.cancelAction,
      options: { opensAppToForeground: true, isDestructive: true },
    },
  ]);
  return Notifications;
}

/**
 * Local reminder at 9h on the day the person said they would pay (or in a
 * minute, when that moment already passed). Silently skipped when the
 * platform or the person does not allow notifications: the app still asks
 * on its own the next time it opens.
 */
export async function schedulePaymentReminder(item: {
  id: string;
  description: string;
  amount: string;
  payOn: string;
}) {
  try {
    const Notifications = await prepareReminders();
    if (!Notifications) return;
    const permission = await Notifications.requestPermissionsAsync();
    if (permission.status !== "granted") return;
    const [year, month, day] = item.payOn.split("-").map(Number);
    const at = new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 9, 0, 0);
    const soon = new Date(Date.now() + 60_000);
    await cancelPaymentReminder(item.id);
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: t.notificationTitle,
        body: t.notificationBody(item.description, formatCurrency(item.amount)),
        categoryIdentifier: PAYMENT_CATEGORY,
        data: { kind: PAYMENT_CATEGORY, transactionId: item.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at > soon ? at : soon,
        channelId: PAYMENT_CHANNEL,
      },
    });
    const map = await loadMap();
    map[item.id] = id;
    await AsyncStorage.setItem(STORE_KEY, JSON.stringify(map));
  } catch {
    /* reminders are a convenience: never block saving the entry */
  }
}

export async function cancelPaymentReminder(transactionId: string) {
  const map = await loadMap();
  const id = map[transactionId];
  if (!id) return;
  delete map[transactionId];
  await AsyncStorage.setItem(STORE_KEY, JSON.stringify(map));
  const Notifications = await notifications();
  await Notifications?.cancelScheduledNotificationAsync(id).catch(() => undefined);
}

/**
 * Calls `onAnswer` when the person taps a reminder ("PAID"/"CANCEL" from its
 * buttons, or null when they tapped the notification itself), including the
 * tap that opened the app. Returns a function that stops listening.
 */
export async function listenToReminders(
  onAnswer: (transactionId: string, action: ReminderAction | null) => void,
) {
  const Notifications = await prepareReminders().catch(() => null);
  if (!Notifications) return () => undefined;
  const handle = (response: NotificationResponse) => {
    const data = response.notification.request.content.data as {
      kind?: string;
      transactionId?: string;
    } | null;
    if (data?.kind !== PAYMENT_CATEGORY || !data.transactionId) return;
    const action = response.actionIdentifier;
    onAnswer(data.transactionId, action === "PAID" || action === "CANCEL" ? action : null);
    void Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(
      () => undefined,
    );
  };
  try {
    const last = await Notifications.getLastNotificationResponseAsync();
    if (last) {
      handle(last);
      await Notifications.clearLastNotificationResponseAsync?.();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  } catch {
    return () => undefined;
  }
}
