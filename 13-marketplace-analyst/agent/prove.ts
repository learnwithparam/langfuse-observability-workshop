import { strict as assert } from "node:assert";
import { pool } from "@bootcamp/db";
import { SCORES } from "@bootcamp/signals";
import { flushTracing, startTracing } from "@bootcamp/tracing";
import { metrics } from "../../team-chat/metrics";
import { sign } from "../../team-chat/verify";
import type { StoredMessage } from "../rules/message";
import type { Timeline } from "../rules/parts";
import { converse } from "./converse";
import { recordFeedback } from "./feedback";
import { signUp } from "./seed";

// bun run prove
// One pass through the whole path against the live stack: two customers ask, Langfuse gets their
// sessions, cost and scores, and Team Chat accepts a signed alert. Paid: six real questions.

const QUESTIONS = [
  ["How many orders were delivered late?", "And which state had the most?"],
  ["What are the top five categories by sales?", "Only for 2018?"],
  ["Which payment type is used most?", "How many instalments on average?"],
];
const CHAT = "http://localhost:3133";
const WAIT_MS = 180_000;

type Chunk = { type: string; messageId?: string; data?: unknown };
type Score = { name: string; value: unknown };

const from = new Date().toISOString();
const sessions: string[] = [];
const users: string[] = [];
const traces: string[] = [];
const answers: { id: string; userId: string }[] = [];
let usd = 0;

async function ask(conversationId: string, userId: string, text: string) {
  const message: StoredMessage = { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] };
  const stream = await converse(conversationId, userId, message, "prove");
  assert(stream, `Could not open a chat for: ${text}`);
  // The cost chunk is a running total, so the last one is the cost of this answer.
  let cost = 0;
  for await (const chunk of stream as unknown as AsyncIterable<Chunk>) {
    if (chunk.type === "start") answers.push({ id: chunk.messageId ?? "", userId });
    if (chunk.type === "data-trace") traces.push((chunk.data as { traceId: string }).traceId);
    if (chunk.type === "data-timeline") cost = (chunk.data as Timeline).costUsd;
  }
  usd += cost;
}

async function scoresOf(traceId: string): Promise<Score[]> {
  const login = btoa(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`);
  const response = await fetch(`${process.env.LANGFUSE_BASE_URL}/api/public/v3/scores?traceId=${traceId}`, {
    headers: { Authorization: `Basic ${login}` },
    signal: AbortSignal.timeout(30_000),
  });
  assert(response.ok, `Langfuse's scores API answered ${response.status}.`);
  return ((await response.json()) as { data: Score[] }).data;
}

// Langfuse takes a little while to store what was sent, so each check is tried until it holds.
async function eventually<T>(what: string, check: () => Promise<T>): Promise<T> {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    try {
      const got = await check();
      console.log(`ok  ${what}`);
      return got;
    } catch (error) {
      if (Date.now() > until) throw error;
      await Bun.sleep(5_000);
    }
  }
}

async function grouped(field: "userId" | "sessionId", wanted: string[]) {
  const rows = await metrics(
    {
      view: "observations",
      metrics: [{ measure: "totalCost", aggregation: "sum" }],
      dimensions: [{ field }],
      top: 100,
    },
    { from, to: new Date().toISOString() },
  );
  for (const id of wanted) {
    const row = rows.find((each) => each[field] === id);
    assert(Number(row?.sum_totalCost) > 0, `No cost yet for ${field} ${id}.`);
  }
}

async function inLangfuse() {
  await eventually("each customer has cost in Langfuse", () => grouped("userId", users));
  await eventually("each conversation has cost in Langfuse", () => grouped("sessionId", sessions));
  await eventually("the code scores and the Not helpful click are on the traces", async () => {
    const all = (await Promise.all(traces.map(scoresOf))).flat();
    const named = (name: string) => all.filter((score) => score.name === name);
    assert(named(SCORES.answered.name).length, "No answered score yet.");
    assert(named(SCORES.sqlRepairs.name).length, "No sql_repairs score yet.");
    assert(
      named(SCORES.helpful.name).some((score) => !Number(score.value)),
      "No Not helpful score yet.",
    );
  });
}

// A sample alert, signed the way Langfuse signs, so this does not wait for a real one.
async function inTeamChat() {
  const secret = process.env.TEAM_CHAT_WEBHOOK_SECRET;
  assert(secret, "TEAM_CHAT_WEBHOOK_SECRET is not set. Learner page 5 shows where it comes from.");
  const id = crypto.randomUUID();
  const body = JSON.stringify({
    id,
    type: "monitor-alert",
    payload: {
      message: { title: "Proof sample", body: "Sent by bun run prove." },
      severity: "OK",
      window: "15m",
      fromTimestamp: from,
      toTimestamp: new Date().toISOString(),
    },
  });
  const sent = await fetch(`${CHAT}/hooks/langfuse`, {
    method: "POST",
    headers: { "x-langfuse-signature": sign(body, secret, Math.floor(Date.now() / 1000)) },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(sent.status, 200, "Team Chat did not accept the signed alert.");
  const read = async (path: string) =>
    (await (await fetch(CHAT + path, { signal: AbortSignal.timeout(10_000) })).json()) as {
      id?: string;
      rows?: unknown[];
    }[];
  await eventually("Team Chat shows the alert with its numbers in the thread", async () => {
    assert((await read("/api/channels/analyst-alerts")).some((message) => message.id === id));
    assert((await read(`/api/messages/${id}`))[0]?.rows?.length, "No numbers in the thread yet.");
  });
}

startTracing();
for (const [at, chat] of QUESTIONS.entries()) {
  // Three conversations, two customers.
  users[at % 2] ??= await signUp(`prove-${Date.now()}-${at}`, "Proof", "traffic.learnwithparam.test");
  const session = crypto.randomUUID();
  sessions.push(session);
  for (const question of chat) await ask(session, users[at % 2] as string, question);
}
const last = answers.at(-1) as { id: string; userId: string };
assert(await recordFeedback(last.id, last.userId, false), "The feedback was not saved.");
await flushTracing();
await pool.end();

await inLangfuse();
await inTeamChat();
console.log(
  `Proved with ${traces.length} questions for US$${usd.toFixed(4)} on ${process.env.MODEL_PROVIDER}.`,
);
process.exit(0);
