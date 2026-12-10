import { costOf } from "@bootcamp/model/cost";
import { startActiveObservation } from "@langfuse/tracing";
import { generateText, hasToolCall, isStepCount } from "ai";
import { MAX_QUERIES, MAX_TOOL_STEPS } from "../../rules/limits";
import { analystId, analystModel } from "../model";
import { traced } from "../prompt";
import { schemaTools } from "./schema-tools";

// The tool loop the SQL agent and the error agent share: look at the schema, then submit queries.

export type Written = { queries: string[]; reasoning: string; toolCalls: string[]; cost: number };

function trail(calls: { toolName: string; input: unknown }[]): string[] {
  return calls
    .filter((call) => call.toolName !== "submitQuery")
    .map((call) => {
      const { name } = call.input as { name?: string };
      return name ? `${call.toolName} ${name}` : call.toolName;
    });
}

export function writeQueries(instructions: string, prompt: string, name: string): Promise<Written> {
  return startActiveObservation(name, async (span) => {
    const written = await loop(instructions, prompt, name);
    span.update({ input: prompt, output: { queries: written.queries, reasoning: written.reasoning } });
    return written;
  });
}

async function loop(instructions: string, prompt: string, name: string): Promise<Written> {
  const id = analystId();
  const result = await generateText({
    model: analystModel({ thinks: true, id }),
    instructions,
    prompt,
    tools: schemaTools,
    stopWhen: [hasToolCall("submitQuery"), isStepCount(MAX_TOOL_STEPS)],
    telemetry: traced(name),
  });
  const costs = await Promise.all(result.steps.map((step) => costOf(id, step.usage)));
  const calls = result.steps.flatMap((step) => step.toolCalls);
  const submitted = calls.findLast((call) => call.toolName === "submitQuery")?.input as
    | { queries?: string[]; reasoning?: string }
    | undefined;
  return {
    queries: (submitted?.queries ?? []).slice(0, MAX_QUERIES),
    reasoning: submitted?.reasoning ?? "",
    toolCalls: trail(calls),
    cost: costs.reduce((sum, cost) => sum + cost, 0),
  };
}
