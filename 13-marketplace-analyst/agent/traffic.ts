import { parseArgs } from "node:util";
import { pool } from "@bootcamp/db";
import { flushTracing, startTracing } from "@bootcamp/tracing";
import { sql } from "drizzle-orm";
import { db } from "../db/queries";
import type { StoredMessage } from "../rules/message";
import type { Timeline } from "../rules/parts";
import { converse } from "./converse";
import { recordFeedback } from "./feedback";
import { cutAccess, restoreAccess } from "./outage";
import { signUp } from "./seed";
import traffic from "./traffic.json" with { type: "json" };

// bun run traffic -- [--rounds 3] [--burst 60] [--incident]
// Simulated customers who use the app the way a person does: their own account, their own chats, the
// same code the chat page calls. Paid: every question is a real model call.

const DOMAIN = "traffic.learnwithparam.test";
const AT_ONCE = 4;

type Turn = { q: string; feedback: string | null };
type Chat = { userId: string; turns: Turn[] };

const budget = Number(process.env.TRAFFIC_BUDGET_USD || 3);
let spent = 0;
let asked = 0;

// An account is made once and used again, so each customer keeps one history in Langfuse.
async function account(key: string, name: string): Promise<string> {
  const found = await db.execute(sql`select id from "user" where email = ${`${key}@${DOMAIN}`}`);
  const [row] = found.rows as { id: string }[];
  return row?.id ?? signUp(key, name, DOMAIN);
}

type Chunk = { type: string; messageId?: string; data?: unknown; errorText?: string };

async function ask(conversationId: string, userId: string, turn: Turn) {
  const message: StoredMessage = {
    id: crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text: turn.q }],
  };
  const stream = await converse(conversationId, userId, message, "traffic");
  if (!stream) throw new Error(`Could not open a chat for: ${turn.q}`);
  let answerId = "";
  let usd = 0;
  for await (const chunk of stream as unknown as AsyncIterable<Chunk>) {
    if (chunk.type === "error") console.log(`  failed: ${turn.q} (${chunk.errorText})`);
    if (chunk.type === "start") answerId = chunk.messageId ?? "";
    if (chunk.type === "data-timeline") usd = (chunk.data as Timeline).costUsd;
  }
  spent += usd;
  console.log(`  ${++asked}. ${turn.q} (US$${spent.toFixed(2)} so far)`);
  if (turn.feedback) await recordFeedback(answerId, userId, turn.feedback === "up");
}

async function run(chats: Chat[]) {
  const waiting = [...chats];
  const worker = async () => {
    for (let chat = waiting.shift(); chat; chat = waiting.shift()) {
      const conversationId = crypto.randomUUID();
      for (const turn of chat.turns) {
        if (spent >= budget) return;
        await ask(conversationId, chat.userId, turn);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

const everyday = traffic.personas.flatMap((person) => person.chats.flat());

// One customer who sends question after question: the spend spike. Four chats side by side, because
// the turns of one chat have to come one after the other.
async function burst(count: number): Promise<Chat[]> {
  const userId = await account("bulk-exporter", "Bulk Exporter");
  const turns = Array.from({ length: count }, (_, at) => ({
    q: (everyday[at % everyday.length] as Turn).q,
    feedback: null,
  }));
  return Array.from({ length: AT_ONCE }, (_, lane) => ({
    userId,
    turns: turns.filter((_turn, at) => at % AT_ONCE === lane),
  }));
}

// Ordinary questions from three customers while the database refuses the analyst. They say so.
async function incident(): Promise<Chat[]> {
  const people = traffic.personas.slice(0, 3);
  const ids = await Promise.all(people.map((person) => account(person.key, person.name)));
  return people.flatMap((person, at) =>
    person.chats.map((turns) => ({
      userId: ids[at] as string,
      turns: [{ q: (turns[0] as Turn).q, feedback: "down" }],
    })),
  );
}

async function rounds(count: number): Promise<Chat[]> {
  const chats: Chat[] = [];
  for (const person of traffic.personas) {
    const userId = await account(person.key, person.name);
    for (const turns of person.chats) chats.push({ userId, turns });
  }
  return Array.from({ length: count }, () => chats).flat();
}

const { values } = parseArgs({
  options: {
    rounds: { type: "string", default: "3" },
    burst: { type: "string" },
    incident: { type: "boolean", default: false },
  },
});

function plan() {
  if (values.burst) return burst(Number(values.burst));
  if (values.incident) return incident();
  return rounds(Number(values.rounds));
}

startTracing();
// A run that was stopped half way may have left the access cut, so every run starts by giving it back.
await restoreAccess();
const chats = await plan();
if (values.incident) {
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => restoreAccess().finally(() => process.exit(1)));
  await cutAccess();
  console.log("The analyst can no longer read the records.");
}
try {
  await run(chats);
} finally {
  await restoreAccess();
}
await flushTracing();
await pool.end();
const stopped = spent >= budget ? ` Stopped at the budget of US$${budget}.` : "";
const provider = process.env.MODEL_PROVIDER;
console.log(`Asked ${asked} questions for US$${spent.toFixed(4)} on ${provider}.${stopped}`);
process.exit(0);
