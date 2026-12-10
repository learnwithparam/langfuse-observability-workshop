import { generateKeyPairSync, randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { model, required } from "@bootcamp/model";
import { priceOf, readPrices } from "@bootcamp/model/cost";
import { portOf } from "@bootcamp/products";
import { $ } from "bun";

// bun run setup: everything a fresh clone needs, in order. Safe to run again.

const step = (name: string) => console.log(`\n== ${name}`);
const secret = () => randomBytes(32).toString("hex");

// Writes .env on the first run and fills the one secret it can make itself.
function writeEnvFile() {
  if (existsSync(".env")) return;
  const example = readFileSync(".env.example", "utf8");
  writeFileSync(".env", example.replace(/^BETTER_AUTH_SECRET=$/m, `BETTER_AUTH_SECRET=${secret()}`), {
    mode: 0o600,
  });
  for (const [, name, value] of readFileSync(".env", "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)) {
    process.env[name as string] ||= value;
  }
}

// The gateway container routes only once it and Langfuse share two keys. Compose reads them from
// langfuse/.env. Keys already there stay.
function writeGatewayKeys() {
  const file = "langfuse/.env";
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (text.includes("LANGFUSE_AI_GATEWAY_SERVICE_KEY=")) return;
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = privateKey.export({ type: "sec1", format: "pem" }).toString().trim().replace(/\n/g, "\\n");
  const lines = `LANGFUSE_AI_GATEWAY_SERVICE_KEY=${secret()}\nLANGFUSE_AI_GATEWAY_JWT_PRIVATE_KEY='${pem}'\n`;
  writeFileSync(file, `${text}${lines}`, { mode: 0o600 });
}

const answers = (url: string) =>
  fetch(url, { signal: AbortSignal.timeout(2_000) }).then(
    (response) => response.ok,
    () => false,
  );

const COMPOSE = ["-f", "langfuse/docker-compose.yml", "-f", "langfuse/workshop.override.yml"];

// A stack started from another folder keeps its gateway keys there. Take a copy, so a restart of one
// service from this folder does not lose them.
async function reuseKeys() {
  const mine = "langfuse/.env";
  if (existsSync(mine)) return;
  const labels = "label=com.docker.compose.project=langfuse";
  const format = '{{.Label "com.docker.compose.project.working_dir"}}';
  const found = await $`docker ps --filter ${labels} --format ${format}`.text();
  const theirs = `${found.split("\n")[0]}/.env`;
  if (existsSync(theirs)) copyFileSync(theirs, mine);
}

// Before 4.95.0 the New Alert form crashes as soon as you pick a filter value. A copy pulled
// earlier stays on this machine until you pull again.
async function warnIfOld(health: string) {
  const { version } = (await (await fetch(health, { signal: AbortSignal.timeout(2_000) })).json()) as {
    version: string;
  };
  if (Bun.semver.order(version, "4.95.0") >= 0) return;
  console.warn(
    `Langfuse ${version} is too old to create alerts with filters. Update it with:\n` +
      `  docker compose ${COMPOSE.join(" ")} pull && bun run setup`,
  );
}

// A Langfuse already running on this machine is used as it is, with one change: it must be allowed to
// send a webhook to Team Chat. Compose restarts web and worker only when that setting is new.
async function langfuse() {
  const health = `${required("LANGFUSE_BASE_URL")}/api/public/health`;
  const ready = `${required("LANGFUSE_GATEWAY_URL")}/ready`;
  const running = (await answers(health)) && (await answers(ready));
  if (running) await reuseKeys();
  writeGatewayKeys();
  if (running) {
    console.log("Using the Langfuse already running. Its web and worker restart once if a setting changed.");
    await $`docker compose ${COMPOSE} up -d --no-deps langfuse-web langfuse-worker`;
  } else await $`docker compose ${COMPOSE} up -d`;
  for (let attempt = 0; attempt < 90; attempt++) {
    if ((await answers(health)) && (await answers(ready))) {
      await warnIfOld(health);
      return console.log("Langfuse is ready.");
    }
    await Bun.sleep(2_000);
  }
  throw new Error("Langfuse did not start. Run `docker compose -f langfuse/docker-compose.yml logs`.");
}

// One call to Langfuse's public API, with the project keys in .env.
async function api(path: string, method = "GET", body?: unknown) {
  const login = btoa(`${required("LANGFUSE_PUBLIC_KEY")}:${required("LANGFUSE_SECRET_KEY")}`);
  const response = await fetch(`${required("LANGFUSE_BASE_URL")}/api/public/${path}`, {
    method,
    headers: { Authorization: `Basic ${login}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Langfuse ${path}: ${response.status} ${await response.text()}`);
  return response;
}

async function checkProjectKeys() {
  const login = btoa(`${required("LANGFUSE_PUBLIC_KEY")}:${required("LANGFUSE_SECRET_KEY")}`);
  const response = await fetch(`${required("LANGFUSE_BASE_URL")}/api/public/projects`, {
    headers: { Authorization: `Basic ${login}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Langfuse refused the project keys in .env (${response.status}).`);
}

// The provider key in .env, if there is one. Setup copies it into Langfuse; the app never reads it.
const provider = () => (process.env.MODEL_PROVIDER === "openrouter" ? "openrouter" : "anthropic");
const providerKey = () =>
  process.env[provider() === "openrouter" ? "OPENROUTER_API_KEY" : "ANTHROPIC_API_KEY"] || "";

// The gateway's connections and keys have no public API, so setup signs in as the workshop user
// and calls the Langfuse web app's own API, as its pages do. Pinned to the Langfuse 4 image.
const ORG = "workshop";
async function signIn() {
  const base = required("LANGFUSE_BASE_URL");
  const jar = new Map<string, string>();
  const keep = (response: Response) => {
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(";")[0] ?? "";
      const at = pair.indexOf("=");
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
  };
  const cookie = () => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const signal = () => AbortSignal.timeout(30_000);
  const csrf = await fetch(`${base}/api/auth/csrf`, { signal: signal() });
  keep(csrf);
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const login = new URLSearchParams({
    csrfToken,
    email: "learner@workshop.local",
    password: "workshop-password",
    json: "true",
  });
  keep(
    await fetch(`${base}/api/auth/callback/credentials`, {
      method: "POST",
      redirect: "manual",
      signal: signal(),
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookie() },
      body: login,
    }),
  );
  return async <T>(procedure: string, input: Record<string, unknown>, read = false): Promise<T> => {
    const json = JSON.stringify({ json: { orgId: ORG, ...input } });
    const response = read
      ? await fetch(`${base}/api/trpc/${procedure}?input=${encodeURIComponent(json)}`, {
          headers: { cookie: cookie() },
          signal: signal(),
        })
      : await fetch(`${base}/api/trpc/${procedure}`, {
          method: "POST",
          headers: { "content-type": "application/json", cookie: cookie() },
          body: json,
          signal: signal(),
        });
    const body = (await response.json()) as {
      result?: { data: { json: T } };
      error?: { json: { message: string } };
    };
    if (!body.result)
      throw new Error(`Langfuse ${procedure}: ${body.error?.json.message ?? response.status}`);
    return body.result.data.json;
  };
}

type Call = Awaited<ReturnType<typeof signIn>>;

// Points the gateway at the workshop project, so every call is a trace there, and makes the
// connection named after the provider. Both are kept as they are when they already exist.
async function prepareGateway(call: Call) {
  const { isConfigured } = await call<{ isConfigured: boolean }>("aiGateway.getSetupStatus", {}, true);
  if (!isConfigured) {
    const projects = (await (await api("projects")).json()) as { data: { id: string }[] };
    const project = projects.data[0]?.id;
    if (!project) throw new Error("Langfuse has no project for the gateway to record into.");
    await call("aiGateway.updateConfig", { defaultIngestionProjectId: project, ingestionMode: "FULL" });
    console.log("Set the gateway to record every call in the workshop project.");
  }
  const { data } = await call<{ data: { name: string }[] }>("aiGateway.listConnections", {}, true);
  if (data.some((item) => item.name === provider())) return;
  await call("aiGateway.createConnection", {
    name: provider(),
    provider: provider().toUpperCase(),
    credential: providerKey(),
  });
  console.log(`Made the gateway connection "${provider()}" from the key in .env.`);
}

// Makes a gateway key and writes it to .env.
async function makeGatewayKey(call: Call) {
  const key = await call<{ secretKey: string }>("aiGateway.createApiKey", { name: "workshop" });
  const text = readFileSync(".env", "utf8");
  const line = `GATEWAY_KEY=${key.secretKey}`;
  const next = /^GATEWAY_KEY=.*$/m.test(text)
    ? text.replace(/^GATEWAY_KEY=.*$/m, line)
    : `${text}\n${line}\n`;
  writeFileSync(".env", next, { mode: 0o600 });
  process.env.GATEWAY_KEY = key.secretKey;
  console.log("Made a gateway key and wrote it to .env.");
}

// 401: this Langfuse does not know the key (a fresh Langfuse forgets every key). 403: it knows the
// key but may not use the gateway.
const refused = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  (error.statusCode === 401 || error.statusCode === 403);

// One tiny paid call proves the connection, the gateway key and the provider together. With a
// provider key in .env, setup makes whatever the gateway lacks, and replaces a key it refuses.
async function checkGateway() {
  const call = providerKey() ? await signIn() : undefined;
  if (call) await prepareGateway(call);
  if (!process.env.GATEWAY_KEY && call) await makeGatewayKey(call);
  if (!process.env.GATEWAY_KEY) {
    console.error(`
Put your provider key in .env as ANTHROPIC_API_KEY (or OPENROUTER_API_KEY), and setup makes the
gateway connection and key itself. Or make them by hand in Langfuse (${required("LANGFUSE_BASE_URL")},
learner@workshop.local / workshop-password):
  1. AI Gateway, Connections: add your provider key, and name the connection anthropic (or openrouter).
  2. AI Gateway, Keys: create a key, and put it in .env as GATEWAY_KEY.
Then run \`bun run setup\` again.`);
    process.exit(1);
  }
  const { generateText } = await import("ai");
  const ask = () =>
    generateText({
      model: model("claude-haiku-5-5"),
      maxOutputTokens: 128,
      prompt: "Reply with the word ready.",
    });
  const reply = await ask().catch(async (error) => {
    if (!refused(error) || !call) throw error;
    console.log("The gateway refused the key in .env, so setup makes a new one.");
    await makeGatewayKey(call);
    return ask();
  });
  console.log(`The gateway answered: ${reply.text.trim()}`);
}

// Langfuse Topics runs its own models, and needs an embedding model that Anthropic does not have.
const TOPICS = "topics";
const TOPICS_MODELS = [
  "anthropic/claude-haiku-5.5",
  "anthropic/claude-sonnet-5.5",
  "openai/text-embedding-3-small",
];
async function checkTopicsConnection() {
  const list = (await (await api("llm-connections?limit=100")).json()) as { data: { provider: string }[] };
  if (list.data.some((item) => item.provider === TOPICS))
    return console.log(`Langfuse has the "${TOPICS}" connection.`);
  const key = process.env.OPENROUTER_API_KEY;
  if (key) {
    await api("llm-connections", "PUT", {
      provider: TOPICS,
      adapter: "openai",
      secretKey: key,
      baseURL: "https://openrouter.ai/api/v1",
      customModels: TOPICS_MODELS,
      withDefaultModels: false,
    });
    return console.log(`Made the "${TOPICS}" connection from the OpenRouter key.`);
  }
  console.log(`
Topics needs one more connection. Add it in Langfuse (${required("LANGFUSE_BASE_URL")}):
  Settings, LLM Connections, add one. Provider name ${TOPICS}, adapter openai, base URL
  https://openrouter.ai/api/v1, custom models ${TOPICS_MODELS.join(", ")}, and your OpenRouter key.
Everything else works without it.`);
}

// Langfuse ships prices only for older Claude models, and the apps' spending cap refuses a model it
// cannot price. Dollars per token from https://platform.claude.com/docs/en/about-claude/pricing
// (Haiku 5.5 at prompts up to 100K tokens). A model Langfuse already prices keeps its price.
const PRICES = {
  "claude-sonnet-5-5": { input: 2e-6, output: 10e-6, read: 0.1e-6, write: 2.5e-6 },
  "claude-haiku-5-5": { input: 0.1e-6, output: 0.5e-6, read: 0.01e-6, write: 0.125e-6 },
};
async function addPrices() {
  const rows = await readPrices();
  for (const [name, price] of Object.entries(PRICES)) {
    if (priceOf(rows, name)) continue;
    await api("models", "POST", {
      modelName: name,
      matchPattern: `(?i)^(anthropic[:/])?${name.replace(/-5-5$/, "-5[-.]5")}$`,
      unit: "TOKENS",
      pricingTiers: [
        {
          name: "Standard",
          isDefault: true,
          priority: 0,
          conditions: [],
          prices: {
            input: price.input,
            output: price.output,
            cache_read_input_tokens: price.read,
            cache_creation_input_tokens: price.write,
          },
        },
      ],
    });
    console.log(`Added the price of ${name} to Langfuse.`);
  }
}

step("Writing .env");
writeEnvFile();
step("Langfuse");
await langfuse();
await checkProjectKeys();
step("Model prices");
await addPrices();
step("The gateway");
await checkGateway();
step("The Topics connection");
await checkTopicsConnection();
step("The analyst's database");
await $`docker compose up -d --wait products-db`;
await $`bunx auth@1.7.23 migrate --config packages/auth/auth.ts -y`;
await $`bunx drizzle-kit migrate`.cwd("13-marketplace-analyst");
step("The marketplace's records (a download of about 45 MB on the first run)");
await $`bun run --cwd 13-marketplace-analyst setup`;
step("Team Chat");
await $`docker compose up -d --wait --force-recreate team-chat`;
const port = portOf("marketplace-analyst");
console.log(
  `\nDone. Run \`bun run dev\` and open http://localhost:${port}. Team Chat: http://localhost:3133`,
);
