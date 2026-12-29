import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router, useScrollToTop, type Href } from "expo-router";
import { useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { demoProfile } from "../../src/constants/demo";
import { nav } from "../../src/i18n/nav";
import { useAuth } from "../../src/providers/auth-provider";
import { api } from "../../src/services/api";
import { demoMode } from "../../src/services/supabase";
import { useTheme, type ThemePreference } from "../../src/theme/theme-provider";
import {
  layout,
  radius,
  spacing,
  touch,
  typography,
} from "../../src/theme/tokens";
import type { Profile } from "../../src/types/api";
import { openInnerTab } from "../../src/utils/navigation";

type MenuItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  open: () => void;
};
const go = (href: Href) => () => router.push(href);

const menu: MenuItem[] = [
  {
    icon: "pie-chart-outline",
    label: nav.more.planning,
    open: () => openInnerTab("planning", "profile"),
  },
  {
    icon: "card-outline",
    label: nav.more.cards,
    open: () => openInnerTab("cards", "profile"),
  },
  { icon: "wallet-outline", label: nav.more.accounts, open: go("/accounts") },
  {
    icon: "person-circle-outline",
    label: nav.more.myAccount,
    open: go({ pathname: "/settings/[section]", params: { section: "account" } }),
  },
  { icon: "notifications-outline", label: nav.more.notifications, open: go("/notifications") },
  {
    icon: "shield-checkmark-outline",
    label: nav.more.security,
    open: go({ pathname: "/settings/[section]", params: { section: "security" } }),
  },
  {
    icon: "download-outline",
    label: nav.more.export,
    open: go({ pathname: "/settings/[section]", params: { section: "export" } }),
  },
  {
    icon: "help-circle-outline",
    label: nav.more.help,
    open: go({ pathname: "/settings/[section]", params: { section: "help" } }),
  },
];

export default function ProfileScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { signOut } = useAuth();
  const scroll = useRef<ScrollView>(null);
  useScrollToTop(scroll);
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      demoMode ? Promise.resolve(demoProfile) : api<Profile>("/profile"),
  });
  const displayName = profile.data?.name ?? nav.more.fallbackName;
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  const themes: { value: ThemePreference; label: string }[] = [
    { value: "light", label: nav.more.themeLight },
    { value: "dark", label: nav.more.themeDark },
    { value: "system", label: nav.more.themeSystem },
  ];
  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.text }]}
        >
          {nav.more.title}
        </Text>
        <View style={styles.profile}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[styles.avatarText, { color: colors.onPrimary }]}>
              {initials}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]}>
              {displayName}
            </Text>
            <Text style={{ color: colors.textMuted, marginTop: 3, fontSize: typography.label }}>
              {profile.data?.email ?? nav.more.loadingProfile}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.menu,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {menu.map((item, index) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              onPress={item.open}
              style={[
                styles.menuRow,
                index < menu.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
            >
              <Ionicons name={item.icon} size={22} color={colors.primary} />
              <Text
                style={{
                  color: colors.text,
                  flex: 1,
                  fontWeight: "600",
                  fontSize: typography.body,
                }}
              >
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
        <Text style={[styles.section, { color: colors.textMuted }]}>
          {nav.more.appearance}
        </Text>
        <View
          accessibilityRole="radiogroup"
          style={[
            styles.themeRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {themes.map((theme) => (
            <Pressable
              key={theme.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: preference === theme.value }}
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
                  fontSize: typography.label,
                }}
              >
                {theme.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            void signOut().then(() => router.replace("/(auth)/sign-in"))
          }
          style={styles.logout}
        >
          <Ionicons name="log-out-outline" size={22} color={colors.danger} />
          <Text
            style={{
              color: colors.danger,
              fontWeight: "800",
              fontSize: typography.body,
            }}
          >
            {nav.more.signOut}
          </Text>
        </Pressable>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: typography.caption,
            textAlign: "center",
            marginTop: spacing.xl,
          }}
        >
          Finora 1.0.0
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
    width: "100%",
    maxWidth: layout.formMaxWidth,
    alignSelf: "center",
  },
  title: {
    fontSize: typography.headline + 2,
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
  avatarText: { fontWeight: "800", fontSize: typography.title },
  name: { fontWeight: "800", fontSize: typography.title },
  section: {
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  themeRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xxs,
  },
  theme: {
    flex: 1,
    minHeight: touch.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
  menu: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    overflow: "hidden",
  },
  menuRow: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  logout: {
    minHeight: touch.min + 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
});
