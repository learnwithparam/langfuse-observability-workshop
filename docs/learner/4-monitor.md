# 4. Monitor

## 1. Hook & Goal

**The problem:** Langfuse can show cost and speed by itself. It cannot know if your app did its job. A run with no error can still give the customer nothing.

**Your goal:** Add your own scores, and put cost, speed and quality on one dashboard.

### New words

- **Score.** A score is a value that you attach to a trace.
- **Metric.** A metric is a number that counts or adds up many traces.
- **p95.** The p95 time is the time that 95 out of 100 runs stay under.

## 2. Picture & Mental Model

<!-- canvas -->
![Score each run to watch quality.](../images/canvas/score-each-run-to-watch-quality.svg)

> **Shows:** Langfuse measures cost and speed. Your code and the click add the quality to each trace.
<!-- /canvas -->

| Number | Who sets it |
|---|---|
| Count, cost, tokens, time | Langfuse measures these by itself |
| `answered`: 1 or 0 | Your code, on every data question |
| `sql_repairs`: a count | Your code, on every data question |
| `user_feedback`: 1 or 0 | A person who clicks **Helpful** or **Not helpful** |

No model judges the answers here. Code scores are cheap, so they can cover every run.

| Piece | What it shows | Why you check it |
|---|---|---|
| Home | Traces, cost and speed, with no code from you | It is the first place to look. |
| Score | A value attached to one trace | It tells you if one answer worked. |
| Dashboard | Your widgets on one page | It shows cost, speed and quality together. |
| Metrics command | The same numbers, in your terminal | It matches the dashboard for the same range. |

## 3. Hands-On Steps

### Step 1: Read what you get for free

Open **Home** in Langfuse. Set **Env** to `observability`.

Expect: traces, model cost and cost by model, with no code from you.

**Fix if stuck:** If Home shows nothing, check that **Env** is set to `observability`. Then ask one question in the app.

### Step 2: Give a verdict

Ask a question in the app. Under the answer, click **Not helpful**.

![An answer in the analyst with the Helpful and Not helpful buttons](../images/analyst-feedback.png)

> **Shows:** The two buttons under an answer. A click becomes a score on that answer's trace.

Open the newest trace in Langfuse and pick **Scores**.

Expect: `answered`, `sql_repairs` and `user_feedback`.

**Fix if stuck:** If `user_feedback` is missing, click the button again, then refresh the trace.

### Step 3: Build the dashboard

Open **Dashboards**, click **New dashboard** and pick **Blank dashboard**. Open the three-dot menu, click **Edit name & description** and name it `Analyst health`. At the top, set **Env** to `observability`.

For each widget, click **Add your first widget** or **Add widget**, and pick the chart. Type the widget name, then set **From**, **Where**, **Aggregate** and **Group by** as in the table. Click **Add widget** to save it.

| Widget name | Chart | From | Where | Aggregate | Group by |
|---|---|---|---|---|---|
| Questions | Big number | Observations | `name:analyst-question` | Count | |
| Cost | Big number | Observations | | Sum, Total cost | |
| SQL repairs | Histogram | Scores numeric | `name:sql_repairs` | Histogram, Value | |
| p95 answer time | Line chart | Observations | `name:analyst-question` | p95, Latency | |
| Cost by customer | Bar chart | Observations | | Sum, Total cost | User id |
| Answered rate | Line chart | Scores boolean | `name:answered` | Avg, Value | |
| Helpful rate | Line chart | Scores boolean | `name:user_feedback` | Avg, Value | |

**Aggregate** starts as one box. Pick what to measure in it, such as **Total cost**. A second box then appears for how to add it up, such as **Sum**.

![The Analyst health dashboard with seven widgets](../images/analyst-health.png)

> **Shows:** Cost, speed and quality of the analyst on one page.

Expect: the dashboard shows seven widgets, one for each row of the table.

**Fix if stuck:** If a widget is empty, check that its **Where** filter matches the name in the table.

### Step 4: Read the same numbers from code

```bash
bun run metrics -- --hours 24
```

Expect: questions, cost, cost for one question, p95 answer time, the two rates and the top customers.

**Fix if stuck:** If the command prints no numbers, ask a few questions first, then run it again.

The numbers match the dashboard for the same range. Use this when you want a number in your own tool.

## 4. Code Pointer

- `packages/signals/signals.ts`: the score names, in one place.
- `13-marketplace-analyst/agent/signals.ts`: the two code scores. A greeting gets no `answered` score, so it cannot count as a failure.
- `13-marketplace-analyst/agent/feedback.ts`: the person's click.
- `team-chat/metrics.ts`: the Metrics API queries.

## 5. Self-Check

**Question:** Which score of your own app can code set, with no model?

**Answer:** `answered` and `sql_repairs`. Your code sets both on every data question. A person sets `user_feedback`.

**Question:** The answered rate is fine and the helpful rate drops. What does that tell you?

**Answer:** The app runs without errors, but people find the answers less useful. Read the traces that got Not helpful.
