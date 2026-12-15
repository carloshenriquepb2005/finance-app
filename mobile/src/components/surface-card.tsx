import type { PropsWithChildren } from "react";
import { View, type ViewProps } from "react-native";
import { radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/theme-provider";

export function SurfaceCard({
  children,
  style,
  ...props
}: PropsWithChildren<ViewProps>) {
  const { colors } = useTheme();
  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.xl,
          padding: spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
