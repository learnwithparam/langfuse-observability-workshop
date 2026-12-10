# 3. What people ask

## 1. Hook & Goal

**The problem:** You have many traces now. Nobody reads them all, so nobody knows what customers ask, or where the app gives up.

**Your goal:** Let Langfuse Topics group the traces, and find one group that needs work.

### New words

- **Topic.** A topic is a group of traces that are about the same thing.
- **Facet.** A facet is one way of grouping, such as by what the person wanted or by how the run ended.
- **Embedding model.** An embedding model turns text into numbers, so that similar texts can be put together.

## 2. Picture & Mental Model

<!-- canvas -->
![Read what people ask in groups.](../images/canvas/read-what-people-ask-in-groups.svg)

> **Shows:** Many traces become short summaries, then groups, and each group gets a name.
<!-- /canvas -->

Topics reads each trace and writes a short summary for each facet. It turns each summary into numbers. Then it groups the ones that are close, and gives each group a name.

| Piece | What it shows | Why you check it |
|---|---|---|
| Facet | One way to group the traces | Each facet gives a different view of the same traces. |
| Summary | A short note Topics writes for each trace | You can check it against the trace. |
| Group | Traces that are close in meaning | Each group is one thing customers ask, or one way a run ends. |
| Name | The label Topics gives the group | You read it first, then open two traces to check it. |

It is a map, not a count you can alert on. Use it to decide what to read.

## 3. Hands-On Steps

### Step 1: Check the connection

`bun run setup` made a connection named `topics` from your OpenRouter key. In Langfuse, you see it under **Settings**, **LLM Connections**.

Expect: the connection `topics` is in the list.

**Fix if stuck:** If `topics` is not there, run `bun run setup` again. It needs your OpenRouter key in `.env`.

### Step 2: Set up Topics

Open **Topics** and click **Set up topics**. The setup has three parts.

| Part | Setting | Value |
|---|---|---|
| 1 | Facets | Intent, Sentiment, Outcome, Issues |
| 1 | Connection | `topics` |
| 1 | Summaries | `anthropic/claude-haiku-5.5` |
| 1 | Embeddings | `openai/text-embedding-3-small` |
| 1 | Grouping | `anthropic/claude-sonnet-5.5` |
| 2 | Filter | `env:observability` |
| 2 | Sampling rate | 100% |
| 3 | Name | `Analyst questions` |

The embedding model cannot change later without starting again.

In the last part, click **Estimate cost**. Ours was about US$0.88 for each 1000 traces, paid to OpenRouter. Then click **Start analyzing**.

Expect: the Topics page shows that analysis has started.

**Fix if stuck:** If a value will not save, check the table above. Use the exact model names.

### Step 3: Read Outcome first

The first groups need a few minutes. Open the **Outcome** tab and pick the **Treemap** view.

![The Outcome map in Langfuse Topics, with groups such as refused requests and permission errors](../images/topics-outcome.png)

> **Shows:** Each box is one way a run ended. A bigger box holds more traces.

In our run, one group was "Stopped at permission error, awaiting user choice". That was a real database fault from the drill on page 5. Another was "Declined: required data absent from database". That group lists things customers want that the app does not have.

Expect: the Outcome map shows boxes with names.

**Fix if stuck:** If the map is empty, wait a few minutes and refresh. Topics needs time to read the traces.

### Step 4: Open a group

Click a group and read two of its traces. Ask what one change helps the most people.

Expect: you can name one change for the group you picked.

**Fix if stuck:** If the traces do not match the group name, read them again. Trust the traces, not the name.

Your group names will differ from ours. The Intent facet was weak for us. It mostly named the app's own steps. Sentiment showed nothing until 100 traces.

## 4. Code Pointer

- `scripts/setup.ts`, `checkTopicsConnection`: makes the `topics` connection.

## 5. Self-Check

**Question:** Name one group you saw, and a change to test for it.

**Answer:** Take the group "Declined: required data absent from database". Test a change that adds the missing data to the app.

**Question:** Why is a group name not enough to act on?

**Answer:** A name says what the traces are about. It does not say why the app failed. Read two traces before you change anything.
