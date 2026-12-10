import { teamChat, welcome } from "./app";
import { rows, stats } from "./metrics";
import { openStore } from "./store";

// A small chat that stands in for Slack, so the workshop needs no accounts. Langfuse posts its
// alerts here. In your team you point the same automation at Slack, PagerDuty or your own service.

const store = openStore(`${process.env.CHAT_DATA || "/data"}/chat.db`);
welcome(store, new Date().toISOString());

const handle = teamChat({
  store,
  secret: process.env.TEAM_CHAT_WEBHOOK_SECRET,
  numbers: async (range) => {
    const got = await stats(range);
    const spent = (title: string, list: { id: string; usd: number }[]): [string, string][] =>
      list.map((item) => [`${title} ${item.id.slice(0, 8)}`, `US$${item.usd.toFixed(4)}`]);
    return [...rows(got), ...spent("Customer", got.customers), ...spent("Chat", got.chats)];
  },
});

// idleTimeout 0 keeps the live connection to the page open.
const server = Bun.serve({ port: Number(process.env.PORT || 80), idleTimeout: 0, fetch: handle });
console.log(`team-chat: listening on port ${server.port}`);
