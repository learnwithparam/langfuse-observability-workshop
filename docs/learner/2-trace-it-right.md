# 2. Trace it right

## 1. Hook & Goal

**The problem:** Your two traces stand alone. You cannot find them by customer or by chat.

**Your goal:** Put the customer, the chat, tags and a release name on every trace. Then read cost per customer.

### New words

- **Tag.** A tag is a short label on a trace. You filter by it.
- **Metadata.** Metadata is a set of named values on a trace.
- **Release.** The release is the name of the version of your app that made the trace.

## 2. Picture & Mental Model

<!-- canvas -->
![Name the customer on every trace.](../images/canvas/name-the-customer-on-every-trace.svg)

> **Shows:** Your code sets the values once, and Langfuse copies them to every step below.
<!-- /canvas -->

You write these values once, at the top of the run. Langfuse copies them to every step below it.

| Value | Where it comes from | What you can ask later |
|---|---|---|
| `sessionId` | the chat | Show me this whole chat |
| `userId` | the signed-in account | What does this customer cost? |
| `tags` | the prompt name, and where the question came from | Show only real chats |
| `metadata` | the same facts, with names | Which model and prompt made this? |
| `version` | `ANALYST_RELEASE` in `.env` | Did the new release do worse? |

## 3. Hands-On Steps

### Step 1: Put the two lines back

In `13-marketplace-analyst/agent/agent.ts`, put back `sessionId` and `userId`. The whole block must read like this.

```ts
  const attributes = {
    traceName: TRACE_NAME,
    sessionId: who.sessionId,
    userId: who.userId,
    tags: [`prompts-${process.env.ANALYST_PROMPTS || "full"}`, surface],
    metadata: { surface, setup: setupName() },
    version: process.env.ANALYST_RELEASE || "v1",
  };
```

The block goes to `propagateAttributes`. That puts the values on every step of the run.

Expect: the file saves with the same block as above.

**Fix if stuck:** If the editor shows an error, check that each line ends with a comma and the block has its closing brace.

### Step 2: Ask again

Ask two questions in one new chat.

Expect: two new traces, both in the same session.

**Fix if stuck:** If the traces show no session, save `agent.ts` again and restart the app.

### Step 3: Read the chat as a session

In Langfuse, open **Sessions** and pick the newest one.

![A session in Langfuse with two traces, their cost and the user](../images/session.png)

> **Shows:** Both questions of one chat sit together, with the total cost and the customer.

Expect: the session lists both questions, with one total cost.

**Fix if stuck:** If the session is missing, check that the newest trace has a session name.

### Step 4: Read cost per customer

Run a round of simulated customers. This is paid. It cost us US$0.63.

```bash
bun run traffic -- --rounds 1
```

Expect: the last line says how many questions it asked and what they cost.

**Fix if stuck:** If the command stops with a key error, check that `.env` has both keys.

Open **Users**.

![The Users page in Langfuse with tokens and cost for each customer](../images/users.png)

> **Shows:** Each row is one customer, with their traces, tokens and cost.

Expect: one row for each simulated customer, with a cost.

### Step 5: Check the tags and the release

Open one trace and pick the **Metadata** tab.

![The metadata of one trace: environment, version, session, user and setup](../images/trace-metadata.png)

> **Shows:** The trace holds its session and user, its release and its setup.

Expect: the trace shows the session, the user and the release name.

**Fix if stuck:** If the user is empty, check that `userId` is in the block from Step 1.

## 4. Code Pointer

- `13-marketplace-analyst/agent/agent.ts`: `propagateAttributes`.
- `13-marketplace-analyst/agent/converse.ts`: passes the chat and the account to the analyst.
- `scripts/setup.ts`, `addPrices`: Langfuse needs a price for a model before it can show cost.

## 5. Self-Check

**Question:** Your cost column shows zero. What do you check first?

**Answer:** Check that the model has a price in Langfuse. `addPrices` in `scripts/setup.ts` adds the prices.

**Question:** Why do you set these values at the top of the run, and not on each model call?

**Answer:** The values go to every step below the top. One block covers the whole run, so you write it once.
