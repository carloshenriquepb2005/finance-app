import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/theme-provider";
import { radius, spacing, touch, typography } from "../theme/tokens";

type ToastOptions = {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
};
const DEFAULT_DURATION_MS = 6000;
type ToastState = ({ message: string } & ToastOptions) | null;
const ToastContext = createContext<
  ((message: string, options?: ToastOptions) => void) | null
>(null);

/** Short confirmation at the bottom, with an optional action such as "Desfazer". */
export function ToastProvider({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string, options?: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, ...options });
    timer.current = setTimeout(
      () => setToast(null),
      options?.durationMs ?? DEFAULT_DURATION_MS,
    );
  }, []);
  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={styles.wrap}>
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.toast, { backgroundColor: colors.text }]}
          >
            <Text style={{ color: colors.background, flex: 1, fontSize: typography.body, fontWeight: "700" }}>
              {toast.message}
            </Text>
            {toast.actionLabel ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
                style={styles.action}
              >
                <Text style={{ color: colors.primarySoft, fontWeight: "800", fontSize: typography.body }}>
                  {toast.actionLabel}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: spacing.xxl + spacing.huge,
    alignItems: "center",
    paddingHorizontal: spacing.lg,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: touch.min,
    width: "100%",
    maxWidth: 520,
  },
  action: { minHeight: touch.min, justifyContent: "center", paddingHorizontal: spacing.xs },
});
