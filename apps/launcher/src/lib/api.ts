const API_URL = import.meta.env.VITE_API_URL ?? 'https://minecraft.aayushchouhan.in';

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const json = await res.json() as { success: boolean; data: T; error?: string };

  if (!json.success) {
    throw new Error(json.error ?? `Request failed: ${path}`);
  }

  return json.data;
}
