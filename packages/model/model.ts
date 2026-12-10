import { createAnthropic } from "@ai-sdk/anthropic";

// The one door for every model call in the TypeScript app. Every call goes through the Langfuse AI
// gateway: the provider key lives in a gateway connection, and the app holds only a gateway key.
//
// MODEL_PROVIDER picks the connection, anthropic (the default) or openrouter. Both serve Claude in
// the Anthropic message format, so nothing else changes. The code names a model by Anthropic's id
// and the door rewrites it on the way out.

export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env, then run \`bun run setup\`.`);
  return value;
}

export const PROVIDERS = ["anthropic", "openrouter"] as const;
export type Provider = (typeof PROVIDERS)[number];

export function providerOf(setting: string = process.env.MODEL_PROVIDER || "anthropic"): Provider {
  const provider = PROVIDERS.find((each) => each === setting);
  if (!provider) throw new Error(`MODEL_PROVIDER is "${setting}". Use anthropic or openrouter.`);
  return provider;
}

// The gateway names a model by its connection. OpenRouter writes claude-sonnet-5-5 as
// anthropic/claude-sonnet-5.5.
export function gatewayName(id: string, provider: Provider): string {
  const theirs = provider === "openrouter" ? `anthropic/${id.replace(/-(\d+)-(\d+)$/, "-$1.$2")}` : id;
  return `${provider}:${theirs}`;
}

export function onTheWire(body: string, provider: Provider): string {
  const parsed = JSON.parse(body) as { model: string };
  return JSON.stringify({ ...parsed, model: gatewayName(parsed.model, provider) });
}

export function model(id: string) {
  const provider = providerOf();
  const send = (url: Parameters<typeof fetch>[0], init?: RequestInit) =>
    fetch(url, {
      ...init,
      body: typeof init?.body === "string" ? onTheWire(init.body, provider) : init?.body,
    });
  return createAnthropic({
    baseURL: `${required("LANGFUSE_GATEWAY_URL")}/anthropic/v1`,
    authToken: required("GATEWAY_KEY"),
    fetch: send as typeof fetch,
  })(id);
}
