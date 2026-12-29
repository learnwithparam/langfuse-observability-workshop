import { $ } from "bun";

// bun run check: the gate. Every step must pass with no errors and no warnings. No step calls a model.
// It needs the analyst's Postgres (bun run setup), because the rules tests use the real database.
// bun scripts/check.ts --offline runs only the steps that need no database and no network.
// .github/workflows/check.yml runs that, so a page or a lint fault fails the pull request.

const offline = process.argv.includes("--offline");

const steps: { name: string; offline: boolean; run: () => Promise<unknown> }[] = [
  { name: "Types", offline: true, run: () => $`bunx tsc -p .` },
  { name: "Lint and format", offline: true, run: () => $`bunx biome ci --error-on-warnings .` },
  {
    name: "Tests",
    offline: false,
    run: () => $`bun test --path-ignore-patterns '**/agent.test.ts' --path-ignore-patterns '**/e2e.test.ts'`,
  },
  // The part of the tests that needs no database, so a pull request runs it too.
  { name: "Script tests", offline: true, run: () => $`bun test scripts` },
  // A copy from learnwithparam/teach. Change it there, then copy.
  {
    name: "Plain writing",
    offline: true,
    run: () => $`node scripts/plain-rules.mjs README.md docs/learner/*.md`,
  },
  // A copy from learnwithparam/teach. Sentence length, paragraph length, grade and the five-part lesson shape.
  {
    name: "Learner pages",
    offline: true,
    run: () => $`node scripts/learner-clarity.mjs`,
  },
  // A copy from learnwithparam/teach. The first lesson page names the app before the problem.
  {
    name: "First page app",
    offline: true,
    run: () => $`node scripts/app-hook.mjs docs/learner/1-the-problem.md`,
  },
];

for (const step of steps) {
  if (offline && !step.offline) continue;
  console.log(`\n== ${step.name}`);
  await step.run();
}
console.log(offline ? "\nAll offline checks passed." : "\nAll checks passed.");
