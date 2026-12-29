import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  View,
  useWindowDimensions,
  type ColorValue,
} from "react-native";
import { AddMenu } from "../../src/components/add-menu";
import { nav } from "../../src/i18n/nav";
import { PaymentConfirmations } from "../../src/components/payment-confirmations";
import { PendingInviteDialog } from "../../src/components/pending-invite";
import { layout, typography } from "../../src/theme/tokens";
import { useTheme } from "../../src/theme/theme-provider";
import { localMonth } from "../../src/utils/date";
import { resetTabOrigin } from "../../src/utils/navigation";
import { sheetHome } from "../../src/utils/sheet-home";
import { useStatement } from "../../src/utils/statement";

export default function TabsLayout() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const desktop = width >= layout.desktopBreakpoint;
  const [menuOpen, setMenuOpen] = useState(false);
  // On phones the bar keeps five places; the rest live under "Mais".
  const onlyDesktop = desktop ? undefined : null;
  const icon =
    (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ color }: { color: ColorValue }) {
      return <Ionicons name={name} size={24} color={color} />;
    };
  return (
    <>
      <Tabs
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          tabBarPosition: desktop ? "left" : "bottom",
          tabBarLabelPosition: desktop ? "beside-icon" : "below-icon",
          tabBarActiveTintColor: colors.primary,
          tabBarActiveBackgroundColor: desktop
            ? colors.primarySoft
            : "transparent",
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: desktop
            ? {
                minWidth: layout.sidebarWidth,
                paddingTop: 16,
                backgroundColor: colors.surface,
                borderRightColor: colors.border,
              }
            : {
                minHeight: 80,
                paddingTop: 8,
                paddingBottom: 12,
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
          tabBarLabelStyle: {
            fontSize: typography.caption,
            fontWeight: "700",
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: nav.tabs.home, tabBarIcon: icon("home-outline") }}
        />
        <Tabs.Screen
          name="sheet"
          listeners={{
            // "Lançamentos" always opens the month's summary cards, even when
            // a section or the full sheet was left open.
            tabPress: () => sheetHome.request(),
          }}
          options={{
            title: nav.tabs.sheet,
            tabBarIcon: icon("grid-outline"),
          }}
        />
        <Tabs.Screen
          name="add"
          options={{
            title: nav.tabs.add,
            tabBarButton: ({ accessibilityState }) => (
              <Pressable
                accessibilityLabel={nav.addButtonLabel}
                accessibilityRole="button"
                accessibilityState={accessibilityState}
                onPress={() => setMenuOpen(true)}
                style={
                  desktop
                    ? { alignItems: "center", paddingVertical: 12 }
                    : { flex: 1, alignItems: "center" }
                }
              >
                <View
                  style={{
                    marginTop: desktop ? 0 : -18,
                    width: 60,
                    height: 60,
                    borderRadius: 20,
                    backgroundColor: colors.primary,
                    alignItems: "center",
                    justifyContent: "center",
                    shadowColor: colors.primary,
                    shadowOpacity: 0.28,
                    shadowRadius: 10,
                    elevation: 8,
                  }}
                >
                  <Ionicons name="add" size={32} color={colors.onPrimary} />
                </View>
              </Pressable>
            ),
          }}
        />
        <Tabs.Screen
          name="family"
          options={{
            title: nav.tabs.family,
            tabBarIcon: icon("people-outline"),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: nav.tabs.more,
            tabBarIcon: icon("ellipsis-horizontal-circle-outline"),
          }}
        />
        <Tabs.Screen
          name="transactions"
          listeners={({ navigation }) => ({
            // Opened from the desktop sidebar: a clean list, with no origin.
            tabPress: () => {
              if (navigation.isFocused()) return;
              resetTabOrigin("transactions");
              useStatement
                .getState()
                .set({ filters: {}, search: "", month: localMonth() });
            },
          })}
          options={{
            title: nav.tabs.search,
            href: onlyDesktop,
            tabBarIcon: icon("search-outline"),
          }}
        />
        <Tabs.Screen
          name="planning"
          listeners={{ tabPress: () => resetTabOrigin("planning") }}
          options={{
            title: nav.tabs.planning,
            href: onlyDesktop,
            tabBarIcon: icon("pie-chart-outline"),
          }}
        />
        <Tabs.Screen
          name="cards"
          listeners={{ tabPress: () => resetTabOrigin("cards") }}
          options={{
            title: nav.tabs.cards,
            href: onlyDesktop,
            tabBarIcon: icon("card-outline"),
          }}
        />
      </Tabs>
      <AddMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />
      <PendingInviteDialog />
      <PaymentConfirmations />
    </>
  );
}
