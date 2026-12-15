import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, Tabs } from "expo-router";
import { useEffect } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { copy } from "../../src/i18n/family";
import { pendingInviteKey } from "../../src/services/pending-invite";
import { layout } from "../../src/theme/tokens";
import { useTheme } from "../../src/theme/theme-provider";

export default function TabsLayout() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const desktop = width >= layout.desktopBreakpoint;
  useEffect(() => {
    void AsyncStorage.getItem(pendingInviteKey).then((code) => {
      if (code) router.push({ pathname: "/join", params: { code } });
    });
  }, []);
  return (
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
              height: 74,
              paddingTop: 8,
              paddingBottom: 10,
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Início",
          tabBarIcon: ({ color }) => (
            <Ionicons name="home-outline" size={23} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: "Movimentos",
          tabBarIcon: ({ color }) => (
            <Ionicons name="swap-horizontal-outline" size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: "",
          tabBarButton: ({ accessibilityState }) => (
            <Pressable
              accessibilityLabel="Adicionar movimentação"
              accessibilityRole="button"
              accessibilityState={accessibilityState}
              onPress={() => router.push("/ai")}
              style={
                desktop
                  ? { alignItems: "center", paddingVertical: 12 }
                  : { flex: 1, alignItems: "center" }
              }
            >
              <View
                style={{
                  marginTop: desktop ? 0 : -18,
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  backgroundColor: colors.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  shadowColor: colors.primary,
                  shadowOpacity: 0.28,
                  shadowRadius: 10,
                  elevation: 8,
                }}
              >
                <Ionicons name="add" size={30} color="#FFF" />
              </View>
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="planning"
        options={{
          title: "Planejar",
          tabBarIcon: ({ color }) => (
            <Ionicons name="pie-chart-outline" size={23} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="cards"
        options={{
          title: copy.menu.cards,
          href: desktop ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Ionicons name="card-outline" size={23} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="family"
        options={{
          title: copy.menu.family,
          href: desktop ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Ionicons name="people-outline" size={23} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Perfil",
          tabBarIcon: ({ color }) => (
            <Ionicons name="person-outline" size={23} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
