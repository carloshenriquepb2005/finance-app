import { zodResolver } from "@hookform/resolvers/zod";
import { Ionicons } from "@expo/vector-icons";
import { Link, router } from "expo-router";
import { useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { z } from "zod";
import { FormScroll } from "../../src/components/keyboard";
import { supabase } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import { useExitOnDoubleBack } from "../../src/utils/use-back";

const schema = z.object({
  email: z.email("Digite um e-mail válido."),
  password: z.string().min(8, "Use ao menos 8 caracteres."),
});
type Values = z.infer<typeof schema>;

export default function SignInScreen() {
  const { colors } = useTheme();
  const password = useRef<TextInput>(null);
  useExitOnDoubleBack({ onlyAtRoot: true });
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });
  const submit = handleSubmit(async (values) => {
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      setError("root", { message: "E-mail ou senha incorretos." });
      return;
    }
    router.replace("/(tabs)");
  });
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <FormScroll contentContainerStyle={styles.content}>
        <View style={[styles.logo, { backgroundColor: colors.primary }]}>
          <Text style={styles.logoText}>f</Text>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>
          Que bom ter você de volta
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Entre para continuar cuidando da sua vida financeira.
        </Text>
        <Controller
          control={control}
          name="email"
          render={({ field: { value, onChange, onBlur } }) => (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>E-mail</Text>
              <TextInput
                accessibilityLabel="E-mail"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => password.current?.focus()}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="voce@email.com"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: errors.email ? colors.danger : colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}
              />
              <Text style={[styles.error, { color: colors.danger }]}>
                {errors.email?.message}
              </Text>
            </View>
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field: { value, onChange, onBlur } }) => (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>Senha</Text>
              <TextInput
                ref={password}
                accessibilityLabel="Senha"
                secureTextEntry
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
                autoComplete="password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="Sua senha"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: errors.password
                      ? colors.danger
                      : colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}
              />
              <Text style={[styles.error, { color: colors.danger }]}>
                {errors.password?.message}
              </Text>
            </View>
          )}
        />
        <Link
          href="/(auth)/forgot-password"
          style={[styles.forgot, { color: colors.primary }]}
        >
          Esqueci minha senha
        </Link>
        {errors.root?.message ? (
          <Text
            accessibilityRole="alert"
            style={[styles.rootError, { color: colors.danger }]}
          >
            {errors.root.message}
          </Text>
        ) : null}
        <Pressable
          disabled={isSubmitting}
          onPress={() => void submit()}
          style={[
            styles.button,
            {
              backgroundColor: colors.primary,
              opacity: isSubmitting ? 0.65 : 1,
            },
          ]}
        >
          <Text style={styles.buttonText}>
            {isSubmitting ? "Entrando…" : "Entrar"}
          </Text>
          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={[styles.signup, { color: colors.textMuted }]}>
          Ainda não tem conta?{" "}
          <Link
            href="/(auth)/sign-up"
            style={{ color: colors.primary, fontWeight: "800" }}
          >
            Criar conta
          </Link>
        </Text>
      </FormScroll>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xl,
  },
  logoText: { color: "#FFF", fontWeight: "900", fontSize: 30 },
  title: { fontSize: 30, lineHeight: 35, fontWeight: "800", letterSpacing: -1 },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    marginTop: spacing.sm,
    marginBottom: spacing.xxl,
  },
  field: { marginBottom: spacing.sm },
  label: { fontSize: 14, fontWeight: "700", marginBottom: spacing.xs },
  input: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  error: { height: 20, marginTop: 4, fontSize: 12 },
  forgot: {
    alignSelf: "flex-end",
    fontWeight: "700",
    marginBottom: spacing.md,
  },
  rootError: { textAlign: "center", marginBottom: spacing.sm },
  button: {
    height: 56,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  buttonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },
  signup: { textAlign: "center", marginTop: spacing.xl },
});
