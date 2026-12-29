import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router, useScrollToTop } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Pressable, Share, Text, View, type ScrollView } from "react-native";
import { ErrorState, LoadingState } from "../../src/components/screen-state";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Screen,
  confirmAction,
} from "../../src/components/ui";
import { copy } from "../../src/i18n/family";
import { api } from "../../src/services/api";
import {
  formatDate,
  useAccounts,
  useCards,
  useFamily,
  type Family,
} from "../../src/services/family";
import { demoMode } from "../../src/services/supabase";
import { useTheme } from "../../src/theme/theme-provider";
import { common } from "../../src/i18n/common";
import { radius, spacing, typography } from "../../src/theme/tokens";
import { useToast } from "../../src/components/toast";

const t = copy.family;

function inviteLink(token: string) {
  const base =
    Platform.OS === "web"
      ? window.location.origin
      : process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "");
  return base ? `${base}/join?code=${token}` : null;
}

/** What the feature is for: open for newcomers, one tap away for everyone else. */
function About({ startOpen }: { startOpen: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(startOpen);
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? t.about.hide : t.about.show}
        onPress={() => setOpen((value) => !value)}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
      >
        <Ionicons name="people-circle-outline" size={26} color={colors.primary} />
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body, flex: 1 }}>
          {t.about.title}
        </Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.textMuted}
        />
      </Pressable>
      {open
        ? t.about.points.map((point) => (
            <View key={point} style={{ flexDirection: "row", gap: spacing.sm }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={{ color: colors.text, fontSize: typography.body, flex: 1 }}>{point}</Text>
            </View>
          ))
        : null}
    </Card>
  );
}

function NoFamily() {
  const client = useQueryClient();
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api("/families", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["family"] }),
  });
  return (
    <>
      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17 }}>
        {t.emptyTitle}
      </Text>
      <Text style={{ color: colors.textMuted }}>{t.emptyBody}</Text>
      <Card>
        <Field
          value={name}
          onChangeText={setName}
          placeholder={t.namePlaceholder}
          maxLength={80}
        />
        <ErrorText error={create.error} />
        <Button
          label={t.create}
          disabled={name.trim().length < 2 || create.isPending}
          onPress={() => create.mutate()}
        />
      </Card>
      <Card>
        <Field
          label={t.haveCode}
          value={code}
          onChangeText={setCode}
          placeholder={t.codePlaceholder}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button
          label={t.continue}
          variant="soft"
          disabled={code.trim().length < 16}
          onPress={() =>
            router.push({ pathname: "/join", params: { code: code.trim() } })
          }
        />
      </Card>
    </>
  );
}

function Members({ family }: { family: Family }) {
  const client = useQueryClient();
  const { colors } = useTheme();
  const admin = family.role === "ADMIN";
  const action = useMutation({
    mutationFn: (request: { path: string; method: string; body?: object }) =>
      api(`/families/me${request.path}`, {
        method: request.method,
        body: request.body ? JSON.stringify(request.body) : undefined,
      }),
    // Role and membership changes alter what every screen is allowed to show.
    onSuccess: () => client.invalidateQueries(),
  });
  return (
    <Card>
      <Text style={{ color: colors.text, fontWeight: "800" }}>{t.members}</Text>
      {family.members.map((member) => (
        <View key={member.id} style={{ gap: spacing.xs }}>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {member.name}
            {member.id === family.memberId ? ` (${t.you})` : ""}
            <Text style={{ color: colors.textMuted, fontWeight: "400" }}>
              {"  ·  "}
              {member.role === "ADMIN" ? t.admin : t.member}
            </Text>
          </Text>
          {admin && member.id !== family.memberId ? (
            <View style={{ flexDirection: "row", gap: spacing.xs }}>
              <View style={{ flex: 1 }}>
                <Button
                  label={member.role === "ADMIN" ? t.demote : t.promote}
                  variant="soft"
                  disabled={action.isPending}
                  onPress={() =>
                    action.mutate({
                      path: `/members/${member.id}`,
                      method: "PATCH",
                      body: {
                        role: member.role === "ADMIN" ? "MEMBER" : "ADMIN",
                      },
                    })
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={t.remove}
                  variant="danger"
                  disabled={action.isPending}
                  onPress={() =>
                    confirmAction(
                      common.dialogs.removeMemberBody,
                      () =>
                        action.mutate({
                          path: `/members/${member.id}`,
                          method: "DELETE",
                        }),
                      {
                        title: common.dialogs.removeMember,
                        confirmLabel: common.dialogs.remove,
                      },
                    )
                  }
                />
              </View>
            </View>
          ) : null}
        </View>
      ))}
      <ErrorText error={action.error} />
      <Button
        label={t.leave}
        variant="danger"
        disabled={action.isPending || demoMode}
        onPress={() =>
          confirmAction(
            t.leaveConfirm,
            () => action.mutate({ path: "/leave", method: "POST" }),
            {
              title: common.dialogs.leaveFamily,
              confirmLabel: common.dialogs.leave,
            },
          )
        }
      />
    </Card>
  );
}

function Invites({ familyName }: { familyName: string }) {
  const client = useQueryClient();
  const { colors } = useTheme();
  const toast = useToast();
  const invites = useQuery({
    queryKey: ["family-invites"],
    enabled: !demoMode,
    queryFn: () =>
      api<{ id: string; expiresAt: string }[]>("/families/me/invites"),
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["family-invites"] });
  const create = useMutation({
    mutationFn: () =>
      api<{ token: string; expiresAt: string }>("/families/me/invites", {
        method: "POST",
      }),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      api(`/families/me/invites/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      create.reset();
      return refresh();
    },
  });
  const token = create.data?.token;
  const link = token ? inviteLink(token) : null;
  const until = create.data ? formatDate(create.data.expiresAt) : "";
  const message = token ? t.inviteMessage(familyName, link ?? token, until) : "";
  const share = async () => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ text: message }).catch(() => undefined);
      return;
    }
    if (Platform.OS === "web") {
      await Clipboard.setStringAsync(message);
      toast(t.copied);
      return;
    }
    await Share.share({ message });
  };
  return (
    <Card>
      <Button
        label={t.invite}
        disabled={create.isPending || demoMode}
        onPress={() => create.mutate()}
      />
      <Text style={{ color: colors.textMuted, fontSize: typography.caption }}>
        {t.inviteHint}
      </Text>
      {token ? (
        <View
          style={{
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.xl,
            backgroundColor: colors.primarySoft,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: colors.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="people" size={22} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: typography.body }}>
                {t.inviteReady}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: typography.caption }}>
                {t.inviteValidUntil(until)}
              </Text>
            </View>
          </View>
          <Text style={{ color: colors.text, fontSize: typography.label }}>
            {link ? t.inviteReadyHint : t.noWebUrl}
          </Text>
          <Text
            selectable
            numberOfLines={2}
            style={{
              color: colors.primary,
              fontWeight: "700",
              fontSize: typography.label,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: spacing.sm,
            }}
          >
            {link ?? token}
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t.copyLink}
                variant="soft"
                onPress={() =>
                  void Clipboard.setStringAsync(link ?? token).then(() => toast(t.copied))
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t.share} onPress={() => void share()} />
            </View>
          </View>
        </View>
      ) : null}
      {invites.data?.length ? (
        <Text style={{ color: colors.text, fontWeight: "800" }}>
          {t.pending}
        </Text>
      ) : null}
      {invites.data?.map((invite) => (
        <View key={invite.id} style={{ gap: spacing.xs }}>
          <Text style={{ color: colors.textMuted }}>
            {t.expiresAt} {formatDate(invite.expiresAt)}
          </Text>
          <Button
            label={t.revoke}
            variant="soft"
            disabled={revoke.isPending}
            onPress={() => revoke.mutate(invite.id)}
          />
        </View>
      ))}
      <ErrorText error={create.error ?? revoke.error} />
    </Card>
  );
}

type ShareRow = {
  memberId: string;
  accountId: string | null;
  creditCardId: string | null;
};

function Sharing({ family }: { family: Family }) {
  const client = useQueryClient();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const cards = useCards();
  const shares = useQuery({
    queryKey: ["family-shares"],
    queryFn: () =>
      demoMode ? Promise.resolve([]) : api<ShareRow[]>("/families/me/shares"),
  });
  const save = useMutation({
    mutationFn: (body: object) =>
      api("/families/me/shares", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["family-shares"] }),
  });
  const others = family.members
    .filter((member) => member.id !== family.memberId)
    .map((member) => ({ value: member.id, label: member.name }));
  const resources = [
    ...(accounts.data ?? []).map((item) => ({
      key: "accountId" as const,
      id: item.id,
      label: `${t.account}: ${item.name}`,
    })),
    ...(cards.data ?? []).map((item) => ({
      key: "creditCardId" as const,
      id: item.id,
      label: `${t.card}: ${item.name}`,
    })),
  ];
  return (
    <Card>
      <Text style={{ color: colors.text, fontWeight: "800" }}>
        {t.sharingTitle}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        {!others.length
          ? t.noMembersToShare
          : !resources.length
            ? t.nothingToShare
            : t.sharingBody}
      </Text>
      {others.length
        ? resources.map((resource) => {
            const selected = (shares.data ?? [])
              .filter((row) => row[resource.key] === resource.id)
              .map((row) => row.memberId);
            return (
              <Chips
                key={resource.id}
                label={resource.label}
                options={others}
                selected={selected}
                onToggle={(memberId) => {
                  if (save.isPending || demoMode || !shares.data) return;
                  save.mutate({
                    [resource.key]: resource.id,
                    memberIds: selected.includes(memberId)
                      ? selected.filter((id) => id !== memberId)
                      : [...selected, memberId],
                  });
                }}
              />
            );
          })
        : null}
      <ErrorText error={save.error ?? shares.error} />
    </Card>
  );
}

export default function FamilyScreen() {
  const query = useFamily();
  const scroll = useRef<ScrollView>(null);
  useScrollToTop(scroll);
  if (query.isLoading) return <LoadingState label={common.loadingMessages.family} />;
  if (query.isError || !query.data)
    return (
      <ErrorState
        message={query.error?.message ?? ""}
        retry={() => void query.refetch()}
      />
    );
  const { family } = query.data;
  return (
    <Screen title={family?.name ?? t.title} scrollRef={scroll}>
      <About key={family ? "member" : "new"} startOpen={!family} />
      {family ? (
        <>
          <Members family={family} />
          {family.role === "ADMIN" ? <Invites familyName={family.name} /> : null}
          <Sharing family={family} />
        </>
      ) : (
        <NoFamily />
      )}
    </Screen>
  );
}
