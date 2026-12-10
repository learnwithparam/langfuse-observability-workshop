import { afterAll, expect, test } from "bun:test";
import { SCORES } from "@bootcamp/signals";
import { eq } from "drizzle-orm";
import type { askAnalyst } from "../agent/agent";
import { converse } from "../agent/converse";
import { type FeedbackScore, recordFeedback } from "../agent/feedback";
import { cutAccess, restoreAccess } from "../agent/outage";
import { scoresFor } from "../agent/signals";
import { db, openConversation, saveMessage } from "../db/queries";
import { runSelect } from "../db/readonly";
import { conversations } from "../db/schema";
import { OVER_BUDGET } from "../rules/replies";
import type { Query } from "../rules/result";

const ran: Query = { id: "q1", sql: "select 1", repairs: 0, columns: [], rows: [] };
const done = { intent: "in_scope", answer: "12 orders.", queries: [ran], repairs: 0 };
const scored = (outcome: typeof done, name: string) =>
  scoresFor(outcome).find((score) => score.name === name)?.value;

test("an answer backed by a query that ran scores 1", () => {
  expect(scored(done, SCORES.answered.name)).toBe(1);
  expect(scored({ ...done, repairs: 2 }, SCORES.sqlRepairs.name)).toBe(2);
});

test("no query that ran, or a question cut off by its budget, scores 0", () => {
  const failed = { ...ran, error: "column does not exist" };
  expect(scored({ ...done, queries: [failed] }, SCORES.answered.name)).toBe(0);
  expect(scored({ ...done, queries: [] }, SCORES.answered.name)).toBe(0);
  expect(scored({ ...done, answer: OVER_BUDGET }, SCORES.answered.name)).toBe(0);
});

test("a greeting or a refused ask gets no score", () => {
  for (const intent of ["greeting", "out_of_scope", "unsafe"])
    expect(scoresFor({ ...done, intent, queries: [] })).toEqual([]);
});

const chat = crypto.randomUUID();
const messageId = crypto.randomUUID();
afterAll(async () => {
  await db.delete(conversations).where(eq(conversations.id, chat));
});

test("feedback is written only for the person who got the answer", async () => {
  await openConversation(chat, "owner", "A question");
  const trace = { type: "data-trace", id: "trace", data: { traceId: "abc123" } };
  await saveMessage(chat, { id: messageId, role: "assistant", parts: [trace] });
  const sent: FeedbackScore[] = [];
  const send = async (score: FeedbackScore) => void sent.push(score);

  expect(await recordFeedback(messageId, "someone-else", false, send)).toBe(false);
  expect(sent).toEqual([]);
  expect(await recordFeedback(messageId, "owner", false, send)).toBe(true);
  expect(sent).toMatchObject([{ traceId: "abc123", name: SCORES.helpful.name, value: 0 }]);
});

test("the browser gets the id the answer is saved under, with who asked", async () => {
  const asked: unknown[] = [];
  const ask = (async (_question, _history, _tell, who) => {
    asked.push(who);
    return { answer: "12 orders.", answerTemplate: "12 orders.", traceId: "abc123" };
  }) as typeof askAnalyst;
  const question = { id: crypto.randomUUID(), role: "user" as const, parts: [{ type: "text", text: "?" }] };
  const stream = await converse(chat, "owner", question, "prove", ask);
  let shownId = "";
  for await (const chunk of stream as unknown as AsyncIterable<{ type: string; messageId?: string }>)
    if (chunk.type === "start") shownId = chunk.messageId ?? "";

  expect(asked).toEqual([{ sessionId: chat, userId: "owner", surface: "prove" }]);
  // The save runs when the stream closes.
  await Bun.sleep(100);
  expect(await recordFeedback(shownId, "owner", true, async () => {})).toBe(true);
});

test("the drill's outage stops the analyst reading, and is undone", async () => {
  const count = "select count(*) from marketplace.orders";
  try {
    await cutAccess();
    await expect(runSelect(count)).rejects.toThrow(/permission denied/);
  } finally {
    await restoreAccess();
  }
  expect((await runSelect(count)).rows.length).toBe(1);
});
