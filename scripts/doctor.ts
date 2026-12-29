import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { portOf } from "@bootcamp/products";
import { type Check, PORTS, portsIn, report, running, settings, versionAtLeast } from "./doctor-checks";

// bun run doctor: is this laptop ready for the workshop? It changes nothing and makes no paid call.
// Run it before `bun run setup` to find a fault early, and after it to see that all parts answer.

function output(command: string[]): string | undefined {
  try {
    const result = Bun.spawnSync(command, { stdout: "pipe", stderr: "ignore", timeout: 15_000 });
    return result.exitCode === 0 ? result.stdout.toString().trim() : undefined;
  } catch {
    return undefined;
  }
}

const taken = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    const done = (answer: boolean) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(1_000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });

const answers = (url: string) =>
  fetch(url, { signal: AbortSignal.timeout(3_000) }).then(
    (response) => response.ok,
    () => false,
  );

const docker = output(["docker", "info", "--format", "{{.ServerVersion}}"]);
const compose = docker ? output(["docker", "compose", "version", "--short"]) : undefined;
const containers = docker ? (output(["docker", "ps", "--format", "{{.Names}}\t{{.Ports}}"]) ?? "") : "";
const env = existsSync(".env") ? settings(readFileSync(".env", "utf8")) : undefined;

const checks: Check[] = [
  {
    ok: versionAtLeast(Bun.version, "1.3.0"),
    says: `Bun ${Bun.version}`,
    fix: "Install Bun 1.3 or newer from https://bun.sh.",
  },
  {
    ok: existsSync("node_modules/ai"),
    says: "The packages",
    fix: "Run `bun install` in this folder.",
  },
  {
    ok: docker !== undefined,
    says: `Docker ${docker ?? ""}`.trim(),
    fix: "Start Docker Desktop and wait until it says it is running. Then run this again.",
  },
  {
    ok: compose !== undefined && versionAtLeast(compose, "2.24.4"),
    says: `Docker Compose ${compose ?? ""}`.trim(),
    fix: "Update Docker. This workshop needs Docker Compose 2.24.4 or newer.",
  },
  {
    ok: env !== undefined,
    says: "The .env file",
    fix: "Run `bun run setup` once. It writes .env and stops.",
  },
];

if (env) {
  const provider = env.MODEL_PROVIDER === "openrouter" ? "OPENROUTER_API_KEY" : "ANTHROPIC_API_KEY";
  checks.push({
    ok: Boolean(env[provider] || env.GATEWAY_KEY),
    says: `A model key (${provider})`,
    fix: `Put your key in .env as ${provider}. Then run \`bun run setup\`.`,
  });
  checks.push({
    ok: Boolean(env.OPENROUTER_API_KEY),
    says: "An OpenRouter key for Topics",
    fix: "Put OPENROUTER_API_KEY in .env. Only the Topics lesson needs it.",
    optional: true,
  });
}

// A port that one of our own containers holds is fine. Any other program on it stops setup.
if (docker) {
  for (const { port, use, container } of PORTS) {
    if (portsIn(containers, container).includes(port)) continue;
    if (!(await taken(port))) continue;
    checks.push({
      ok: false,
      says: `Port ${port} for ${use}`,
      fix: `Another program uses port ${port}. Stop it. To find it, run \`lsof -i :${port}\`.`,
    });
  }
}

if (docker && running(containers, "langfuse-web")) {
  const base = env?.LANGFUSE_BASE_URL ?? "http://localhost:5174";
  const gateway = env?.LANGFUSE_GATEWAY_URL ?? "http://localhost:3031";
  checks.push({
    ok: await answers(`${base}/api/public/health`),
    says: `Langfuse on ${base}`,
    fix: "Wait one minute and run this again. If it still fails, run `bun run setup`.",
  });
  checks.push({
    ok: await answers(`${gateway}/ready`),
    says: "The Langfuse AI gateway",
    fix: "Run `bun run setup` again.",
  });
  checks.push({
    ok: running(containers, "products-db"),
    says: "The analyst's database",
    fix: "Run `bun run setup` again.",
  });
  checks.push({
    ok: await answers("http://localhost:3133"),
    says: "Team Chat on http://localhost:3133",
    fix: "Run `bun run team-chat`.",
  });
} else {
  checks.push({
    ok: false,
    says: "Langfuse is running",
    fix: "Run `bun run setup`. The first time takes a few minutes.",
  });
}

const { lines, ready } = report(checks);
console.log(lines.join("\n"));
if (!ready) process.exit(1);
console.log(`\nReady. Run \`bun run dev\` and open http://localhost:${portOf("marketplace-analyst")}.`);
