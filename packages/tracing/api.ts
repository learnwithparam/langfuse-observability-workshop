import { required } from "@bootcamp/model";

// One call to Langfuse's public API.
export async function api<T>(path: string): Promise<T> {
  const login = btoa(`${required("LANGFUSE_PUBLIC_KEY")}:${required("LANGFUSE_SECRET_KEY")}`);
  const response = await fetch(`${required("LANGFUSE_BASE_URL")}/api/public/${path}`, {
    headers: { Authorization: `Basic ${login}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Langfuse answered ${response.status} to ${path.split("?")[0]}.`);
  return (await response.json()) as T;
}
