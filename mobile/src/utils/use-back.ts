import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler, Platform } from "react-native";
import { useToast } from "../components/toast";
import { common } from "../i18n/common";
import { backFromTab, type InnerTab } from "./navigation";

const EXIT_WINDOW_MS = 2000;

/** The phone's back button on an inner tab returns to the tab that opened it. */
export function useTabBack(tab: InnerTab) {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return undefined;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        backFromTab(tab);
        return true;
      });
      return () => subscription.remove();
    }, [tab]),
  );
}

/**
 * Leaving the app takes two presses of the back button, so one press by
 * mistake never closes it. Only for screens with nothing behind them.
 */
export function useExitOnDoubleBack({ onlyAtRoot = false } = {}) {
  const toast = useToast();
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return undefined;
      let pressedAt = 0;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (onlyAtRoot && router.canGoBack()) return false;
        if (Date.now() - pressedAt < EXIT_WINDOW_MS) {
          BackHandler.exitApp();
          return true;
        }
        pressedAt = Date.now();
        toast(common.pressBackAgain, { durationMs: EXIT_WINDOW_MS });
        return true;
      });
      return () => subscription.remove();
    }, [onlyAtRoot, toast]),
  );
}
