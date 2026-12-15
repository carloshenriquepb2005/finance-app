import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { demoProfile } from "../../src/constants/demo";
import { useAuth } from "../../src/providers/auth-provider";
import { api } from "../../src/services/api";
import { demoMode } from "../../src/services/supabase";
import { useTheme, type ThemePreference } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import type { Profile } from "../../src/types/api";

type MenuItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  section?: "account" | "security" | "export" | "help";
  notifications?: boolean;
};

const menu: MenuItem[] = [
  { icon: "person-outline" as const, label: "Minha conta", section: "account" },
  {
    icon: "notifications-outline" as const,
    label: "Notificações",
    notifications: true,
  },
  {
    icon: "shield-checkmark-outline" as const,
    label: "Segurança e biometria",
    section: "security",
  },
  {
    icon: "download-outline" as const,
    label: "Exportar dados",
    section: "export",
  },
  {
    icon: "help-circle-outline" as const,
    label: "Ajuda e suporte",
    section: "help",
  },
];
export default function ProfileScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { signOut } = useAuth();
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      demoMode ? Promise.resolve(demoProfile) : api<Profile>("/profile"),
  });
  const displayName = profile.data?.name ?? "Sua conta";
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const themes: { value: ThemePreference; label: string }[] = [
    { value: "light", label: "Claro" },
    { value: "dark", label: "Escuro" },
    { value: "system", label: "Sistema" },
  ];
  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Perfil</Text>
        <View style={styles.profile}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]}>
              {displayName}
            </Text>
            <Text style={{ color: colors.textMuted, marginTop: 3 }}>
              {profile.data?.email ?? "Carregando dados…"}
            </Text>
          </View>
          <View style={[styles.plan, { backgroundColor: colors.primarySoft }]}>
            <Text
              style={{ color: colors.primary, fontWeight: "800", fontSize: 11 }}
            >
              {profile.data?.plan ?? "FREE"}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push("/premium")}
          style={[styles.premium, { backgroundColor: colors.primary }]}
        >
          <View>
            <Text style={styles.premiumTitle}>Conheça o Finora Premium</Text>
            <Text style={styles.premiumBody}>
              Relatórios, metas e contas sem limites.
            </Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={30} color="#FFF" />
        </Pressable>
        <Text style={[styles.section, { color: colors.textMuted }]}>
          APARÊNCIA
        </Text>
        <View
          style={[
            styles.themeRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {themes.map((theme) => (
            <Pressable
              key={theme.value}
              onPress={() => setPreference(theme.value)}
              style={[
                styles.theme,
                {
                  backgroundColor:
                    preference === theme.value
                      ? colors.primarySoft
                      : "transparent",
                },
              ]}
            >
              <Text
                style={{
                  color:
                    preference === theme.value
                      ? colors.primary
                      : colors.textMuted,
                  fontWeight: "700",
                  fontSize: 12,
                }}
              >
                {theme.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.section, { color: colors.textMuted }]}>
          CONFIGURAÇÕES
        </Text>
        <View
          style={[
            styles.menu,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {menu.map((item, index) => (
            <Pressable
              key={item.label}
              onPress={() => {
                if (item.notifications) router.push("/notifications");
                else if (item.section)
                  router.push({
                    pathname: "/settings/[section]",
                    params: { section: item.section },
                  });
              }}
              style={[
                styles.menuRow,
                index < menu.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
            >
              <Ionicons name={item.icon} size={21} color={colors.primary} />
              <Text style={{ color: colors.text, flex: 1, fontWeight: "600" }}>
                {item.label}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() =>
            void signOut().then(() => router.replace("/(auth)/sign-in"))
          }
          style={styles.logout}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={{ color: colors.danger, fontWeight: "800" }}>
            Sair da conta
          </Text>
        </Pressable>
        <View>
          <Text
            style={{
              color: colors.textMuted,
              fontSize: 11,
              textAlign: "center",
              marginTop: spacing.xl,
            }}
          >
            Finora 1.0.0
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.huge },
  title: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.7,
    marginTop: spacing.md,
  },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginVertical: spacing.xl,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFF", fontWeight: "800", fontSize: 18 },
  name: { fontWeight: "800", fontSize: 17 },
  plan: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  premium: {
    minHeight: 92,
    borderRadius: radius.xl,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  premiumTitle: { color: "#FFF", fontWeight: "800", fontSize: 16 },
  premiumBody: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 5 },
  section: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  themeRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 4,
  },
  theme: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  menu: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    overflow: "hidden",
  },
  menuRow: {
    minHeight: 57,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  logout: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
});
