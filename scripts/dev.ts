import { portOf } from "@bootcamp/products";
import { $ } from "bun";

// bun run dev: the marketplace analyst. Bun reads the repo's settings when it runs this file, and
// Next inherits them.
const port = portOf("marketplace-analyst");
console.log(`Starting the marketplace analyst on http://localhost:${port}`);
await $`./node_modules/.bin/next dev --port ${port}`.cwd("13-marketplace-analyst");
