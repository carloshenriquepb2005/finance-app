import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Share, Text, View } from "react-native";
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
import { spacing } from "../../src/theme/tokens";

const t = copy.family;

function inviteLink(token: string) {
  const base =
    Platform.OS === "web"
      ? window.location.origin
      : process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "");
  return base ? `${base}/join?code=${token}` : null;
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
                    confirmAction(t.removeConfirm, () =>
                      action.mutate({
                        path: `/members/${member.id}`,
                        method: "DELETE",
                      }),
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
          confirmAction(t.leaveConfirm, () =>
            action.mutate({ path: "/leave", method: "POST" }),
          )
        }
      />
    </Card>
  );
}

function Invites() {
  const client = useQueryClient();
  const { colors } = useTheme();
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
      api<{ token: string }>("/families/me/invites", { method: "POST" }),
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
  return (
    <Card>
      <Button
        label={t.invite}
        disabled={create.isPending || demoMode}
        onPress={() => create.mutate()}
      />
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        {t.inviteHint}
      </Text>
      {token ? (
        <>
          {link ? (
            <Text selectable style={{ color: colors.text }}>
              {t.inviteLink}: {link}
            </Text>
          ) : null}
          <Text selectable style={{ color: colors.text }}>
            {t.inviteCode}: {token}
          </Text>
          {Platform.OS !== "web" ? (
            <Button
              label={t.share}
              variant="soft"
              onPress={() =>
                void Share.share({
                  message: `${t.inviteMessage} ${link ?? token}`,
                })
              }
            />
          ) : null}
        </>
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
  if (query.isLoading) return <LoadingState />;
  if (query.isError || !query.data)
    return (
      <ErrorState
        message={query.error?.message ?? ""}
        retry={() => void query.refetch()}
      />
    );
  const { family } = query.data;
  return (
    <Screen title={family?.name ?? t.title} back="/(tabs)/profile">
      {family ? (
        <>
          <Members family={family} />
          {family.role === "ADMIN" ? <Invites /> : null}
          <Sharing family={family} />
        </>
      ) : (
        <NoFamily />
      )}
    </Screen>
  );
}
