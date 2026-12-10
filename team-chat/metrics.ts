import { ENVIRONMENT, SCORES, TRACE_NAME } from "../packages/signals/signals.ts";

// The numbers behind the alerts, read through Langfuse's Metrics API. `bun run metrics` prints them,
// and Team Chat posts them under each alert. No packages, so the container needs no install.

export type Range = { from: string; to: string };

type Row = Record<string, string | number | null>;
type Query = {
  view: "observations" | "scores-boolean";
  metrics: { measure: string; aggregation: string }[];
  dimensions?: { field: string }[];
  name?: string;
  top?: number;
};

export async function metrics(query: Query, range: Range): Promise<Row[]> {
  const { view, name, top } = query;
  const environment = process.env.LANGFUSE_TRACING_ENVIRONMENT || ENVIRONMENT;
  const filters = [{ column: "environment", operator: "=", value: environment, type: "string" }];
  if (name) filters.push({ column: "name", operator: "=", value: name, type: "string" });
  // Langfuse asks for an order and a limit before it groups by something with many values.
  const ordered = top
    ? { orderBy: [{ field: "sum_totalCost", direction: "desc" }], config: { row_limit: top } }
    : {};
  const body = {
    view,
    metrics: query.metrics,
    dimensions: query.dimensions ?? [],
    filters,
    fromTimestamp: range.from,
    toTimestamp: range.to,
    ...ordered,
  };
  const login = btoa(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`);
  const asked = encodeURIComponent(JSON.stringify(body));
  const url = `${process.env.LANGFUSE_BASE_URL}/api/public/v2/metrics?query=${asked}`;
  const response = await fetch(url, {
    headers: { Authorization: `Basic ${login}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Langfuse's Metrics API answered ${response.status}.`);
  return ((await response.json()) as { data: Row[] }).data;
}

const number = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const count = [{ measure: "count", aggregation: "count" }];
const cost = [{ measure: "totalCost", aggregation: "sum" }];

async function one(query: Query, range: Range, key: string): Promise<number | null> {
  const [row] = await metrics(query, range);
  return number(row?.[key]);
}

// A share of yes among the scores. null when there is no score, which is not the same as zero.
async function share(name: string, range: Range): Promise<number | null> {
  const query: Query = {
    view: "scores-boolean",
    metrics: [...count, { measure: "value", aggregation: "avg" }],
    name,
  };
  const [row] = await metrics(query, range);
  return number(row?.count_count) ? number(row?.avg_value) : null;
}

export type Spender = { id: string; usd: number };

async function spenders(field: "userId" | "sessionId", range: Range): Promise<Spender[]> {
  // One more than we show: calls with no customer are grouped under an empty value.
  const query: Query = { view: "observations", metrics: cost, dimensions: [{ field }], top: 6 };
  const rows = await metrics(query, range);
  return rows
    .filter((row) => row[field] && number(row.sum_totalCost))
    .slice(0, 5)
    .map((row) => ({ id: String(row[field]), usd: Number(row.sum_totalCost) }));
}

export async function stats(range: Range) {
  const question = { view: "observations", name: TRACE_NAME } as const;
  const [questions, usd, p95Ms, answered, helpful, customers, chats] = await Promise.all([
    one({ ...question, metrics: count }, range, "count_count"),
    one({ view: "observations", metrics: cost }, range, "sum_totalCost"),
    one({ ...question, metrics: [{ measure: "latency", aggregation: "p95" }] }, range, "p95_latency"),
    share(SCORES.answered.name, range),
    share(SCORES.helpful.name, range),
    spenders("userId", range),
    spenders("sessionId", range),
  ]);
  return { questions: questions ?? 0, usd: usd ?? 0, p95Ms, answered, helpful, customers, chats };
}

export type Stats = Awaited<ReturnType<typeof stats>>;

const percent = (value: number | null) => (value === null ? "no scores" : `${Math.round(value * 100)}%`);

// The same words in the terminal and in the chat thread.
export function rows(got: Stats): [string, string][] {
  const each = got.questions ? got.usd / got.questions : 0;
  return [
    ["Questions", String(got.questions)],
    ["Cost", `US$${got.usd.toFixed(4)}`],
    ["Cost per question", `US$${each.toFixed(4)}`],
    ["p95 answer time", got.p95Ms ? `${(got.p95Ms / 1000).toFixed(1)}s` : "no answers"],
    ["Answered", percent(got.answered)],
    ["Helpful", percent(got.helpful)],
  ];
}
