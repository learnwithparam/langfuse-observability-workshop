import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PRODUCTS } from "../packages/products/products";
import { ALERTS, SCORES } from "../packages/signals/signals";
import { whenPriced } from "./priced";

// Langfuse matches scores, alerts and links by exact words, so a name that drifts breaks in silence:
// the alert just never fires.

const read = (path: string) => readFileSync(path, "utf8");

test("the app writes every score the alerts and the dashboard read", () => {
  const code = [...new Bun.Glob("13-marketplace-analyst/agent/*.ts").scanSync(".")]
    .filter((file) => !file.endsWith(".test.ts"))
    .map(read)
    .join("\n");
  for (const key of Object.keys(SCORES)) expect(code).toContain(`SCORES.${key}.name`);
  // Running a question needs a model, so the offline check reads that the code scores are still sent.
  expect(read("13-marketplace-analyst/agent/agent.ts")).toContain("      postScores(done);\n");
});

test("the README alert table says what packages/signals says", () => {
  const rows = read("README.md")
    .split("\n")
    .filter((line) => ALERTS.some((alert) => line.startsWith(`| ${alert.name} |`)));
  expect(rows).toEqual(
    ALERTS.map(
      (alert) =>
        `| ${alert.name} | ${alert.data} | ${alert.metric} | ${alert.operator} ${alert.warning} | ${alert.operator} ${alert.alert} | ${alert.window} |`,
    ),
  );
});

test("the ports in the README are the ports the apps use", () => {
  const readme = read("README.md");
  expect(readme).toContain(`http://localhost:${PRODUCTS[0]?.port}`);
  const chat = read("compose.yaml").match(/127\.0\.0\.1:(\d+):80\b/)?.[1];
  expect(readme).toContain(`http://localhost:${chat}`);
  const database = read("compose.yaml").match(/127\.0\.0\.1:(\d+):5432/)?.[1];
  expect(read(".env.example")).toContain(`@localhost:${database}/`);
});

// A floating tag moves under the course: screens change and the written steps go stale.
test("every Langfuse image is pinned to one exact version", async () => {
  const compose = await Bun.file("langfuse/docker-compose.yml").text();
  const images = [...compose.matchAll(/image: docker\.langfuse\.com\/\S+/g)].map((match) => match[0]);
  const versions = images.map((image) => image.match(/:-(\d+\.\d+\.\d+)\}+$/)?.[1]);
  expect(images.length).toBe(3);
  expect(new Set(versions).size).toBe(1);
  expect(versions[0]).toBeDefined();
});

// A worker that starts before web has built the database loads no model prices, and the gateway
// then refuses every model. Only a first start or an upgrade shows it.
test("the Langfuse worker starts only once web is healthy", async () => {
  const override = await Bun.file("langfuse/workshop.override.yml").text();
  expect(override).toMatch(
    /langfuse-worker:\n(?: {4}.*\n)*? {4}depends_on:\n {6}langfuse-web:\n {8}condition: service_healthy/,
  );
  expect(override).toMatch(/langfuse-web:\n {4}healthcheck:/);
});

test("setup waits while Langfuse loads its prices, and for nothing else", async () => {
  let calls = 0;
  const loading = async () => {
    if (++calls < 3) throw new Error("Model is not allowed for this provider connection");
    return "ready";
  };
  expect(await whenPriced(loading, 5, 0)).toBe("ready");
  expect(calls).toBe(3);

  calls = 0;
  const bad = async () => {
    calls++;
    throw new Error("invalid x-api-key");
  };
  await expect(whenPriced(bad, 5, 0)).rejects.toThrow("invalid x-api-key");
  expect(calls).toBe(1);

  const never = async () => {
    throw new Error("Model is not allowed for this provider connection");
  };
  await expect(whenPriced(never, 2, 0)).rejects.toThrow("Model is not allowed");
});
