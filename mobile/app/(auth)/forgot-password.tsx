import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormScroll } from "../../src/components/keyboard";
import { supabase } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { radius, spacing } from "../../src/theme/tokens";
import { goBackOr } from "../../src/utils/navigation";

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    const result = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo:
        Platform.OS === "web"
          ? `${window.location.origin}/reset-password`
          : "finora://reset-password",
    });
    if (result.error)
      setError("Não foi possível enviar o link. Confira o e-mail.");
    else setSent(true);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <FormScroll contentContainerStyle={styles.content}>
        <Pressable onPress={() => goBackOr("/(auth)/sign-in")}>
          <Text style={{ color: colors.primary, fontWeight: "700" }}>
            ‹ Voltar
          </Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>
          {sent ? "Confira seu e-mail" : "Recupere sua senha"}
        </Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          {sent
            ? "Enviamos um link seguro para redefinir sua senha."
            : "Informe seu e-mail e enviaremos um link de recuperação."}
        </Text>
        {!sent ? (
          <>
            <TextInput
              accessibilityLabel="E-mail"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              placeholder="voce@email.com"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            />
            {error ? (
              <Text style={{ color: colors.danger }}>{error}</Text>
            ) : null}
            <Pressable
              onPress={() => void submit()}
              style={[styles.button, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.buttonText}>Enviar link</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={() => router.replace("/(auth)/sign-in")}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Voltar ao login</Text>
          </Pressable>
        )}
      </FormScroll>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  title: { fontSize: 30, fontWeight: "800", marginTop: spacing.xxl },
  body: { fontSize: 16, lineHeight: 24, marginVertical: spacing.lg },
  input: {
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    marginBottom: spacing.sm,
  },
  button: {
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    marginTop: spacing.md,
  },
  buttonText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
});
