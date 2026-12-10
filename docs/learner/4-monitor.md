# 4. Monitor

## 1. Hook & Goal

**The problem:** Langfuse can show cost and speed by itself. It cannot know if your app did its job. A run with no error can still give the customer nothing.

**Your goal:** Add your own scores, and put cost, speed and quality on one dashboard.

### New words

- **Score.** A score is a value that you attach to a trace.
- **Metric.** A metric is a number that counts or adds up many traces.
- **p95.** The p95 time is the time that 95 out of 100 runs stay under.

## 2. Picture & Mental Model

| Number | Who sets it |
|---|---|
| Count, cost, tokens, time | Langfuse measures these by itself |
| `answered`: 1 or 0 | Your code, on every data question |
| `sql_repairs`: a count | Your code, on every data question |
| `user_feedback`: 1 or 0 | A person who clicks **Helpful** or **Not helpful** |

No model judges the answers here. Code scores are cheap, so they can cover every run.

## 3. Hands-On Steps

### Step 1: Read what you get for free

Open **Home** in Langfuse. Set **Env** to `observability`.

Expect: traces, model cost and cost by model, with no code from you.

### Step 2: Give a verdict

Ask a question in the app. Under the answer, click **Not helpful**.

![An answer in the analyst with the Helpful and Not helpful buttons](../images/analyst-feedback.png)

> **Shows:** The two buttons under an answer. A click becomes a score on that answer's trace.

Open the newest trace in Langfuse and pick **Scores**.

Expect: `answered`, `sql_repairs` and `user_feedback`.

### Step 3: Build the dashboard

Open **Dashboards**, make a new one and name it `Analyst health`. Filter the dashboard by environment `observability`. Add these widgets.

| Widget | Data | Metric | Filter | Chart |
|---|---|---|---|---|
| Questions | Observations | Count | Name = `analyst-question` | Big number |
| Cost | Observations | Sum of Total cost | | Big number |
| SQL repairs | Scores (numeric) | Value | Name = `sql_repairs` | Histogram |
| p95 answer time | Observations | p95 of Latency | Name = `analyst-question` | Line over time |
| Cost by customer | Observations | Sum of Total cost, by User ID | | Bar |
| Answered rate | Scores (boolean) | Average of Value | Name = `answered` | Line over time |
| Helpful rate | Scores (boolean) | Average of Value | Name = `user_feedback` | Line over time |

![The Analyst health dashboard with seven widgets](../images/analyst-health.png)

> **Shows:** Cost, speed and quality of the analyst on one page.

### Step 4: Read the same numbers from code

```bash
bun run metrics -- --hours 24
```

Expect: questions, cost, cost for one question, p95 answer time, the two rates and the top customers.

The numbers match the dashboard for the same range. Use this when you want a number in your own tool.

## 4. Code Pointer

- `packages/signals/signals.ts`: the score names, in one place.
- `13-marketplace-analyst/agent/signals.ts`: the two code scores. A greeting gets no `answered` score, so it cannot count as a failure.
- `13-marketplace-analyst/agent/feedback.ts`: the person's click.
- `team-chat/metrics.ts`: the Metrics API queries.

## 5. Self-Check

- Which score of your own app can code set, with no model?
- The answered rate is fine and the helpful rate drops. What does that tell you?
