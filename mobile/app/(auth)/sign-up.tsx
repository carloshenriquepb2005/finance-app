import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { Controller, useForm } from "react-hook-form";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { z } from "zod";
import { supabase } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import { goBackOr } from "../../src/utils/navigation";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome."),
  email: z.email("Digite um e-mail válido."),
  password: z
    .string()
    .min(8, "Use ao menos 8 caracteres.")
    .regex(/[A-Z]/, "Inclua uma letra maiúscula.")
    .regex(/\d/, "Inclua um número."),
});
type Values = z.infer<typeof schema>;

export default function SignUpScreen() {
  const { colors } = useTheme();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const submit = handleSubmit(async ({ name, email, password }) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) return setError("root", { message: error.message });
    router.replace("/(auth)/check-email");
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable accessibilityRole="button" onPress={() => goBackOr("/(auth)/sign-in")}>
          <Text style={{ color: colors.primary, fontWeight: "700" }}>
            ‹ Voltar
          </Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>
          Crie sua conta
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Comece a organizar seu dinheiro com privacidade e clareza.
        </Text>
        {(["name", "email", "password"] as const).map((name) => (
          <Controller
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>
                  {name === "name"
                    ? "Nome"
                    : name === "email"
                      ? "E-mail"
                      : "Senha"}
                </Text>
                <TextInput
                  accessibilityLabel={
                    name === "name" ? "Nome" : name === "email" ? "E-mail" : "Senha"
                  }
                  secureTextEntry={name === "password"}
                  autoCapitalize={name === "email" ? "none" : "sentences"}
                  keyboardType={name === "email" ? "email-address" : "default"}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: errors[name] ? colors.danger : colors.border,
                    },
                  ]}
                />
                <Text
                  style={{
                    color: colors.danger,
                    fontSize: 12,
                    minHeight: 18,
                    marginTop: 4,
                  }}
                >
                  {errors[name]?.message}
                </Text>
              </View>
            )}
          />
        ))}
        {errors.root?.message ? (
          <Text style={{ color: colors.danger, textAlign: "center" }}>
            {errors.root.message}
          </Text>
        ) : null}
        <Pressable
          onPress={() => void submit()}
          disabled={isSubmitting}
          style={[styles.button, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.buttonText}>
            {isSubmitting ? "Criando…" : "Criar minha conta"}
          </Text>
        </Pressable>
        <Text style={[styles.terms, { color: colors.textMuted }]}>
          Ao continuar, você concorda com os Termos de Uso e a Política de
          Privacidade.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  title: {
    fontSize: 30,
    fontWeight: "800",
    marginTop: spacing.xxl,
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 23,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  field: { marginBottom: spacing.sm },
  label: { fontWeight: "700", marginBottom: spacing.xs },
  input: {
    height: 54,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  button: {
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
  buttonText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
  terms: {
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.lg,
  },
});
