import { Ionicons } from "@expo/vector-icons";
import { router, Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { useTheme } from "../../src/theme/theme-provider";

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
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
              onPress={() => router.push("/add")}
              style={{ flex: 1, alignItems: "center" }}
            >
              <View
                style={{
                  marginTop: -18,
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
