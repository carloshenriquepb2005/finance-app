import type { PropsWithChildren, Ref } from "react";
import { Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
} from "react-native-keyboard-controller";
import { spacing } from "../theme/tokens";

/**
 * The scroll of every screen with text fields. The focused field moves above
 * the keyboard and the content can still be scrolled to its end, so the next
 * fields are always reachable. Browsers already do this by themselves.
 */
export function FormScroll({
  ref,
  children,
  ...props
}: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  if (Platform.OS === "web")
    return (
      <ScrollView ref={ref} keyboardShouldPersistTaps="handled" {...props}>
        {children}
      </ScrollView>
    );
  return (
    <KeyboardAwareScrollView
      ref={ref as never}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.huge}
      {...props}
    >
      {children}
    </KeyboardAwareScrollView>
  );
}

/** Lifts a whole sheet or dialog so it stays on top of the keyboard. */
export function KeyboardLift({ children }: PropsWithChildren) {
  if (Platform.OS === "web") return <View style={{ flex: 1 }}>{children}</View>;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
