import { parseArgs } from "node:util";
import { rows, type Spender, stats } from "../../team-chat/metrics";

// bun run metrics -- [--hours 24]
// The dashboard's numbers, read through Langfuse's Metrics API.

const { values } = parseArgs({ options: { hours: { type: "string", default: "24" } } });
const hours = Number(values.hours);
const now = Date.now();
const got = await stats({
  from: new Date(now - hours * 3_600_000).toISOString(),
  to: new Date(now + 60_000).toISOString(),
});

const table = (title: string, lines: [string, string][]) => {
  console.log(`\n${title}`);
  for (const [name, value] of lines) console.log(`  ${name.padEnd(38)} ${value}`);
};
const spent = (list: Spender[]): [string, string][] =>
  list.map((item) => [item.id, `US$${item.usd.toFixed(4)}`]);

table(`Last ${hours} hours`, rows(got));
table("Customers who cost the most", spent(got.customers));
table("Chats that cost the most", spent(got.chats));
