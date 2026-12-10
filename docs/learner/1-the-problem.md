# 1. The problem

## 1. Hook & Goal

**The app:** A marketplace analyst. A seller asks it about orders, and it answers with a table or a chart.

**The problem:** The app is live. Finance says the AI bill went up overnight. A seller says the answers stopped making sense. The team can open a trace, but nobody can say which customer it was, or which chat.

**Your goal:** Set up the workshop, ask the app two questions and find what the trace does not say.

### New words

- **Trace.** A trace is the record of one run of the app.
- **Session.** A session is the set of traces from one chat.

## 2. Picture & Mental Model

<!-- canvas -->
![Follow one question from the chat to Langfuse.](../images/canvas/follow-one-question-from-the-chat-to-langfuse.svg)

> **Shows:** One question goes from the chat to the analyst, then to Langfuse, with the scores and the click.
<!-- /canvas -->

This is the path you build. Follow one question from the chat to Langfuse.

| Piece | What it shows | Why you check it |
|---|---|---|
| Analyst | The app. One question makes one trace. | The trace should name the customer and the chat. |
| Model calls | Each call to the AI model | They hold the tokens and the cost. |
| Code scores | Checks your code sets on each answer | They say if the answer worked. |
| Helpful or Not helpful | The seller's click on an answer | It tells you if the seller was happy. |
| Langfuse | The place where every trace lands | You read the traces here. |

A trace answers "what happened in this run". It answers "who" and "which chat" only if your code says so.

## 3. Hands-On Steps

### Step 1: Set up and start

Follow [Run it](../../README.md#run-it) in the README. Then open http://localhost:3132 and make an account.

Expect: you see the chat of the marketplace analyst.

**Fix if stuck:** If the page does not open, check that Docker is running. Then run the setup again.

### Step 2: Take the customer and the chat off the trace

Open `13-marketplace-analyst/agent/agent.ts`. Find `askAnalyst`. Delete these two lines and save.

```ts
    sessionId: who.sessionId,
    userId: who.userId,
```

This is how many apps look on their first day. The model calls are recorded. Nothing says who made them.

Expect: the file saves, and `askAnalyst` no longer names the chat or the customer.

**Fix if stuck:** If the app still shows the old code, stop it and start it again.

### Step 3: Ask two questions

Ask `How many orders were delivered in 2017?`. Then ask `And in 2018?` in the same chat.

Expect: two answers.

**Fix if stuck:** If a question gets no answer, check that the app runs at http://localhost:3132 and that your keys are in `.env`.

### Step 4: Look for yourself in Langfuse

Open http://localhost:5174. Open **Tracing** and pick your newest trace. Then open **Sessions** and **Users**.

Expect: both traces are there, with their steps and cost. Neither one names a user or a session. So Sessions and Users do not list your chat.

**Fix if stuck:** If no trace shows, wait a minute and refresh. If none shows, check that you asked both questions.

## 4. Code Pointer

- `13-marketplace-analyst/agent/agent.ts`, `askAnalyst`: one question is one trace.
- `packages/tracing/tracing.ts`: sends the traces to Langfuse.

## 5. Self-Check

**Question:** A seller says "your answers were wrong this morning". Which of these can you do now: find their chat, add up their cost, or neither?

**Answer:** Neither, yet. The traces do not name a customer or a chat, so you cannot find them or add up their cost.
