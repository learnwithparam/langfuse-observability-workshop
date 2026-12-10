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
