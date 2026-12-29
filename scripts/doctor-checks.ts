// The parts of `bun run doctor` that need no Docker and no network, so a test can run them.

export type Check = { ok: boolean; says: string; fix: string; optional?: boolean };

// Every port the workshop puts on the laptop, and the container that should hold it.
// scripts/doctor.test.ts holds this list to the compose files.
export const PORTS = [
  { port: 5174, use: "Langfuse", container: "langfuse-web" },
  { port: 3031, use: "the Langfuse AI gateway", container: "langfuse-ai-gateway" },
  { port: 3030, use: "the Langfuse worker", container: "langfuse-worker" },
  { port: 8123, use: "ClickHouse", container: "clickhouse" },
  { port: 9000, use: "ClickHouse", container: "clickhouse" },
  { port: 9090, use: "file storage", container: "minio" },
  { port: 9091, use: "file storage", container: "minio" },
  { port: 6379, use: "Redis", container: "redis" },
  { port: 5432, use: "Langfuse's database", container: "postgres" },
  { port: 5437, use: "the analyst's database", container: "products-db" },
  { port: 3133, use: "Team Chat", container: "team-chat" },
];

export function versionAtLeast(have: string, want: string): boolean {
  const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
  const mine = numbers(have);
  for (const [place, needed] of numbers(want).entries()) {
    const part = mine[place] ?? 0;
    if (part !== needed) return part > needed;
  }
  return true;
}

// The names and values in an .env file. A value may stand in quotes.
export function settings(text: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf("=");
    if (at < 1 || line.startsWith("#")) continue;
    found[line.slice(0, at).trim()] = line
      .slice(at + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return found;
}

// `docker ps` prints one line per container: its name, a tab, then its ports. Compose names a
// container after its project and service, such as langfuse-clickhouse-1.
const linesOf = (containers: string, service: string) =>
  containers.split("\n").filter((line) => {
    const name = line.split("\t")[0] ?? "";
    return name === `langfuse-${service}-1` || name === `langfuse-observability-workshop-${service}-1`;
  });

export const running = (containers: string, service: string) => linesOf(containers, service).length > 0;

export const portsIn = (containers: string, service: string) =>
  linesOf(containers, service).flatMap((line) =>
    [...line.matchAll(/:(\d+)->/g)].map((match) => Number(match[1])),
  );

export function report(checks: Check[]): { lines: string[]; ready: boolean } {
  const lines = checks.map((check) => {
    if (check.ok) return `  ok    ${check.says}`;
    return `  ${check.optional ? "note" : "FAIL"}  ${check.says}: not ready\n        Do this: ${check.fix}`;
  });
  const failed = checks.filter((check) => !check.ok && !check.optional).length;
  if (failed)
    lines.push(`\nNot ready: ${failed} to fix. Start with the first FAIL line, then run this again.`);
  return { lines, ready: failed === 0 };
}
