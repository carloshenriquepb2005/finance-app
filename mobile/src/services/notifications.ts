import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { ptBR } from "../i18n/pt-BR";
import { api } from "./api";

export async function registerForPushNotifications() {
  if (Platform.OS === "android" && isRunningInExpoGo())
    throw new Error(ptBR.pushNotificationsRequireDevelopmentBuild);

  const Notifications = await import("expo-notifications");

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("financial-reminders", {
      name: "Lembretes financeiros",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted")
    throw new Error("Permissão de notificações não concedida.");
  const projectId = Constants.easConfig?.projectId;
  if (!projectId) throw new Error("EAS projectId ainda não foi configurado.");
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  await api("/notifications/devices", {
    method: "POST",
    body: JSON.stringify({
      token: token.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    }),
  });
  return token.data;
}
