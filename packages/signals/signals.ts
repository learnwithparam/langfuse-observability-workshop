// What this workshop watches, in one place: the environment, the scores and the alerts. The app writes
// by these names, Team Chat reads by them, and the README table is tested against them.

export const ENVIRONMENT = "observability";
export const TRACE_NAME = "analyst-question";

export const SCORES = {
  answered: {
    name: "answered",
    dataType: "BOOLEAN",
    meaning: "1 when a data question got an answer backed by a query that ran",
  },
  sqlRepairs: {
    name: "sql_repairs",
    dataType: "NUMERIC",
    meaning: "how many times the SQL had to be fixed",
  },
  helpful: {
    name: "user_feedback",
    dataType: "BOOLEAN",
    meaning: "1 Helpful, 0 Not helpful, clicked by the person",
  },
} as const;

export const ALERT_CHANNEL = "analyst-alerts";

// The three alerts a learner creates under Alerts in Langfuse. A test keeps the README table equal to
// this list. The spend line is about the cost of 50 questions, so a burst of 60 crosses it.
export const ALERTS = [
  {
    name: "Spend spike",
    kind: "a metric Langfuse measures by itself",
    data: "Observations",
    metric: "Sum of Total cost",
    operator: "above",
    warning: 0.5,
    alert: 0.75,
    window: "1 hour",
    trigger: "bun run traffic -- --burst 60",
  },
  {
    name: "Answers failing",
    kind: "our own score, set by code",
    data: "Scores (boolean)",
    metric: `Average of Value, Name = ${SCORES.answered.name}`,
    operator: "below",
    warning: 0.9,
    alert: 0.8,
    window: "15 minutes",
    trigger: "bun run traffic -- --incident",
  },
  {
    name: "Customers unhappy",
    kind: "our own score, set by a person",
    data: "Scores (boolean)",
    metric: `Average of Value, Name = ${SCORES.helpful.name}`,
    operator: "below",
    warning: 0.7,
    alert: 0.5,
    window: "15 minutes",
    trigger: "bun run traffic -- --incident",
  },
] as const;
