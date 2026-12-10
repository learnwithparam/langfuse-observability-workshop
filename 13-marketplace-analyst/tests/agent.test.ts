import { expect, test } from "bun:test";
import { errorAgent } from "../agent/nodes/error-agent";
import { executeSql } from "../agent/nodes/execute-sql";
import type { State } from "../agent/state";

// On the real model and the real data, so it costs money. `bun run check` leaves it out.

test("a query that fails is rewritten from the database's error", async () => {
  const sql = "SELECT state_of_order, count(*) AS orders FROM orders GROUP BY state_of_order";
  const question = "How many orders are there in each order status?";
  const queries = [{ id: "q1", sql, columns: [], rows: [], repairs: 0 }];
  let state = { question, queries, errors: [], toolCalls: [], iteration: 0, cost: 0 } as unknown as State;
  state = { ...state, ...(await executeSql(state)) };
  expect(state.queries[0]?.error).toContain("state_of_order");
  state = { ...state, ...(await errorAgent(state)) };
  state = { ...state, ...(await executeSql(state)) };
  expect(state.queries[0]?.error).toBeUndefined();
  expect(state.queries[0]?.repairs).toBe(1);
}, 60_000);
