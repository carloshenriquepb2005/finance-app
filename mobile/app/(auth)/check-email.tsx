import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";

export default function CheckEmailScreen() {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: spacing.xxl,
        }}
      >
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 28,
            backgroundColor: colors.successSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="mail-outline" size={42} color={colors.success} />
        </View>
        <Text
          style={{
            color: colors.text,
            fontSize: 28,
            fontWeight: "800",
            textAlign: "center",
            marginTop: spacing.xl,
          }}
        >
          Confira seu e-mail
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 16,
            lineHeight: 24,
            textAlign: "center",
            marginTop: spacing.sm,
          }}
        >
          Enviamos uma confirmação. Depois de abrir o link, volte para entrar.
        </Text>
        <Pressable
          onPress={() => router.replace("/(auth)/sign-in")}
          style={{
            backgroundColor: colors.primary,
            height: 54,
            borderRadius: radius.lg,
            alignItems: "center",
            justifyContent: "center",
            alignSelf: "stretch",
            marginTop: spacing.xxl,
          }}
        >
          <Text style={{ color: "#FFF", fontWeight: "800" }}>
            Ir para o login
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
