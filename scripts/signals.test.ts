import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PRODUCTS } from "../packages/products/products";
import { ALERTS, SCORES } from "../packages/signals/signals";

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
