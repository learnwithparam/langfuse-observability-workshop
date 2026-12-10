import { TRACE_NAME } from "@bootcamp/signals";
import { propagateAttributes, startActiveObservation } from "@langfuse/tracing";
import type { Chart } from "../rules/chart-spec";
import type { Step } from "../rules/parts";
import type { Intent } from "../rules/replies";
import type { Query } from "../rules/result";
import { analystGraph } from "./graph";
import { setupName } from "./model";
import { postScores } from "./signals";
import type { State } from "./state";

// Runs the graph for one question and hands over each thing as it happens. The chat, the seed and the
// simulated customers all come through here, so what is traced is what a person gets.

export type Event =
  | { kind: "step"; step: Step }
  | { kind: "queries"; queries: Query[] }
  | { kind: "cost"; costUsd: number };

export type Answered = {
  intent: Intent;
  queries: Query[];
  toolCalls: string[];
  errors: string[];
  repairs: number;
  answer: string;
  answerTemplate: string;
  removed: string[];
  chart?: Chart;
  costUsd: number;
  traceId: string;
};

type Tell = (event: Event) => void;

function absorb(done: Answered, node: string, update: Partial<State>, tell: Tell) {
  const { intent, answer, answerTemplate, removed, chart, queries, iteration } = update;
  const known = { intent, answer, answerTemplate, removed, chart, queries, repairs: iteration };
  Object.assign(done, Object.fromEntries(Object.entries(known).filter(([, value]) => value !== undefined)));
  done.toolCalls.push(...(update.toolCalls ?? []));
  done.errors.push(...(update.errors ?? []));
  done.costUsd += update.cost ?? 0;
  if (node === "executeSql" && queries) tell({ kind: "queries", queries });
  tell({ kind: "cost", costUsd: done.costUsd });
}

async function walk(question: string, history: string, tell: Tell, traceId: string) {
  const done: Answered = {
    traceId,
    intent: "in_scope",
    queries: [],
    toolCalls: [],
    errors: [],
    repairs: 0,
    answer: "",
    answerTemplate: "",
    removed: [],
    costUsd: 0,
  };
  const stream = await analystGraph.stream({ question, history }, { streamMode: ["updates", "custom"] });
  for await (const [mode, chunk] of stream) {
    if (mode === "custom") {
      tell({ kind: "step", step: chunk as Step });
      continue;
    }
    for (const [node, update] of Object.entries(chunk as Record<string, Partial<State>>))
      absorb(done, node, update ?? {}, tell);
  }
  return done;
}

// One question is one trace. Its input is what was asked and its output is what the person got.
// Who is asking, in which chat, and from where. Langfuse puts these on every span of the trace.
export type Surface = "chat" | "traffic" | "prove" | "script";
export type Who = { sessionId?: string; userId?: string; surface?: Surface };

export async function askAnalyst(question: string, history = "(none)", tell: Tell = () => {}, who: Who = {}) {
  const surface = who.surface ?? "script";
  const attributes = {
    traceName: TRACE_NAME,
    sessionId: who.sessionId,
    userId: who.userId,
    tags: [`prompts-${process.env.ANALYST_PROMPTS || "full"}`, surface],
    metadata: { surface, setup: setupName() },
    version: process.env.ANALYST_RELEASE || "v1",
  };
  return propagateAttributes(attributes, () =>
    startActiveObservation(TRACE_NAME, async (span) => {
      span.update({ input: history === "(none)" ? question : { history, question } });
      const done = await walk(question, history, tell, span.traceId);
      const sql = done.queries.map((query) => query.sql);
      const metadata = { route: done.intent, sql };
      span.update({ output: done.answer, metadata });
      postScores(done);
      return done;
    }),
  );
}
