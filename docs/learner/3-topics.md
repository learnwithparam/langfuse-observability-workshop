# 3. What people ask

## 1. Hook & Goal

**The problem:** You have many traces now. Nobody reads them all, so nobody knows what customers ask, or where the app gives up.

**Your goal:** Let Langfuse Topics group the traces, and find one group that needs work.

### New words

- **Topic.** A topic is a group of traces that are about the same thing.
- **Facet.** A facet is one way of grouping, such as by what the person wanted or by how the run ended.
- **Embedding model.** An embedding model turns text into numbers, so that similar texts can be put together.

## 2. Picture & Mental Model

Topics reads each trace and writes a short summary for each facet. It turns each summary into numbers. Then it groups the ones that are close and gives each group a name.

It is a map, not a count you can alert on. Use it to decide what to read.

## 3. Hands-On Steps

### Step 1: Check the connection

`bun run setup` made a connection named `topics` from your OpenRouter key. In Langfuse, you see it under **Settings**, **LLM Connections**.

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

### Step 3: Read Outcome first

The first groups need a few minutes. Open the **Outcome** tab and pick the **Treemap** view.

![The Outcome map in Langfuse Topics, with groups such as refused requests and permission errors](../images/topics-outcome.png)

> **Shows:** Each box is one way a run ended. A bigger box holds more traces.

In our run, one group was "Stopped at permission error, awaiting user choice". That was a real database fault from the drill on page 5. Another was "Declined: required data absent from database". That is a list of things customers want and the app does not have.

### Step 4: Open a group

Click a group and read two of its traces. Ask what one change helps the most people.

Your group names will differ from ours. The Intent facet was weak for us: it mostly named the app's own steps. Sentiment showed nothing until 100 traces.

## 4. Code Pointer

- `scripts/setup.ts`, `checkTopicsConnection`: makes the `topics` connection.

## 5. Self-Check

- Name one group you saw, and a change to test for it.
- Why is a group name not enough to act on?
