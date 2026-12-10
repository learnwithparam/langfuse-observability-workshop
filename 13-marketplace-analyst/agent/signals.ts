import { SCORES } from "@bootcamp/signals";
import { environment, scores } from "@bootcamp/tracing";
import { OVER_BUDGET } from "../rules/replies";
import { type Query, succeeded } from "../rules/result";

// The two scores code can give on its own, on every question. No model is asked to judge.

export type Outcome = { intent: string; answer: string; queries: Query[]; repairs: number };

// null for a greeting or a refused ask: no data answer was owed, so it must not count as a failure.
export function answered(done: Outcome): 0 | 1 | null {
  if (done.intent !== "in_scope") return null;
  return succeeded(done.queries).length > 0 && done.answer !== OVER_BUDGET ? 1 : 0;
}

export function scoresFor(done: Outcome) {
  const made: { name: string; value: number; dataType: "BOOLEAN" | "NUMERIC" }[] = [];
  const value = answered(done);
  if (value === null) return made;
  made.push({ name: SCORES.answered.name, value, dataType: SCORES.answered.dataType });
  made.push({ name: SCORES.sqlRepairs.name, value: done.repairs, dataType: SCORES.sqlRepairs.dataType });
  return made;
}

// Called while the question's span is open, so Langfuse knows which trace the scores belong to.
export function postScores(done: Outcome) {
  for (const score of scoresFor(done)) scores().activeTrace({ ...score, environment: environment() });
}
