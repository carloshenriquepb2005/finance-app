import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { common } from "../i18n/common";
import { copy } from "../i18n/family";
import { api } from "../services/api";
import { pendingInviteKey } from "../services/pending-invite";
import { demoMode } from "../services/supabase";
import { showDialog } from "./dialog";
import { useToast } from "./toast";

const t = copy.family.join;

/**
 * After sign-in or sign-up (or when an invite link opens the app), asks in a
 * dialog whether the person wants to join the family of the stored invite.
 */
export function PendingInviteDialog() {
  const client = useQueryClient();
  const toast = useToast();
  const pathname = usePathname();
  const busy = useRef(false);

  useEffect(() => {
    if (demoMode || busy.current) return;
    busy.current = true;
    void (async () => {
      const code = await AsyncStorage.getItem(pendingInviteKey);
      if (!code) {
        busy.current = false;
        return;
      }
      await AsyncStorage.removeItem(pendingInviteKey);
      try {
        const { familyName } = await api<{ familyName: string }>(
          "/families/invites/preview",
          { method: "POST", body: JSON.stringify({ token: code }) },
        );
        showDialog({
          title: t.dialogTitle(familyName),
          message: t.consent,
          tone: "primary",
          icon: "people-outline",
          actions: [
            {
              label: t.accept,
              onPress: () =>
                void api("/families/invites/accept", {
                  method: "POST",
                  body: JSON.stringify({ token: code }),
                })
                  .then(async () => {
                    await client.invalidateQueries();
                    toast(t.joined(familyName));
                    router.push("/(tabs)/family");
                  })
                  .catch((error: unknown) =>
                    showDialog({
                      title: t.invalidTitle,
                      message: error instanceof Error ? error.message : common.genericError,
                      tone: "warning",
                    }),
                  ),
            },
            { label: t.decline, kind: "soft" },
          ],
        });
      } catch (error) {
        showDialog({
          title: t.invalidTitle,
          message: error instanceof Error ? error.message : common.genericError,
          tone: "warning",
        });
      } finally {
        busy.current = false;
      }
    })();
    // Checked again on every screen change: a link may arrive while the app is open.
  }, [client, pathname, toast]);

  return null;
}
