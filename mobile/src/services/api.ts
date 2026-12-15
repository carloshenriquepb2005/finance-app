import { supabase } from "./supabase";

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(`${apiUrl}/v1${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(data.session
        ? { Authorization: `Bearer ${data.session.access_token}` }
        : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(body?.message ?? "Não conseguimos concluir a solicitação.");
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json"))
    return (await response.text()) as T;
  return response.json() as Promise<T>;
}

export async function apiFile(path: string): Promise<Blob> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(`${apiUrl}/v1${path}`, {
    headers: data.session
      ? { Authorization: `Bearer ${data.session.access_token}` }
      : {},
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(body?.message ?? "Não foi possível exportar os dados.");
  }
  return response.blob();
}
