import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import root from "../package.json" with { type: "json" };

// A learner follows these pages word for word, so a missing picture or command is a broken step.
const pages = [...new Bun.Glob("**/*.md").scanSync(".")].filter(
  (file) => !/node_modules|\.venv|cache/.test(file),
);

test("every link and picture in the docs exists", () => {
  const broken = [];
  for (const page of pages)
    for (const [, target = ""] of readFileSync(page, "utf8").matchAll(/\]\(([^)\s]+)\)/g))
      if (
        !/^(https?:|#|mailto:)/.test(target) &&
        !existsSync(join(dirname(page), target.split("#")[0] ?? ""))
      )
        broken.push(`${page}: ${target}`);
  expect(broken).toEqual([]);
});

test("every bun run command in the docs is a root script", async () => {
  const unknown = [];
  for (const page of pages)
    for (const [, name = ""] of (await Bun.file(page).text()).matchAll(/bun run ([a-z][a-z:-]*)/g))
      if (!(name in root.scripts)) unknown.push(`${page}: bun run ${name}`);
  expect(unknown).toEqual([]);
});
