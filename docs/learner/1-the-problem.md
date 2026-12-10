# 1. The problem

## 1. Hook & Goal

**The app:** A marketplace analyst. A seller asks it about orders, and it answers with a table or a chart.

**The problem:** The app is live. Finance says the AI bill went up overnight. A seller says the answers stopped making sense. The team can open a trace, but nobody can say which customer it was, or which chat.

**Your goal:** Set up the workshop, ask the app two questions and find what the trace does not say.

### New words

- **Trace.** A trace is the record of one run of the app.
- **Session.** A session is the set of traces from one chat.

## 2. Picture & Mental Model

This is the path you build. Each box on the right is something you read in Langfuse.

```mermaid
flowchart LR
  U[Person in the chat] --> A[Analyst: one trace with session, user and tags]
  A --> G[Model calls: tokens and cost]
  A --> S[Code scores: answered, sql_repairs]
  U -- Helpful or Not helpful --> F[Score: user_feedback]
  A & G & S & F --> L[(Langfuse)]
  L --> T[Topics]
  L --> D[Dashboard and Metrics API]
  L --> AL[Alert] -- signed webhook --> TC[Team Chat]
```

A trace answers "what happened in this run". It answers "who" and "which chat" only if your code says so.

## 3. Hands-On Steps

### Step 1: Set up and start

Follow [Run it](../../README.md#run-it) in the README. Then open http://localhost:3132 and make an account.

Expect: you see the chat of the marketplace analyst.

### Step 2: Take the customer and the chat off the trace

Open `13-marketplace-analyst/agent/agent.ts`. Find `askAnalyst`. Delete these two lines and save.

```ts
    sessionId: who.sessionId,
    userId: who.userId,
```

This is how many apps look on their first day. The model calls are recorded, and nothing says who made them.

### Step 3: Ask two questions

Ask `How many orders were delivered in 2017?`. Then ask `And in 2018?` in the same chat.

Expect: two answers.

### Step 4: Look for yourself in Langfuse

Open http://localhost:5174. Open **Tracing** and pick your newest trace. Then open **Sessions** and **Users**.

Expect: both traces are there with their steps and cost. Neither one names a user or a session, so Sessions and Users do not list your chat.

## 4. Code Pointer

- `13-marketplace-analyst/agent/agent.ts`, `askAnalyst`: one question is one trace.
- `packages/tracing/tracing.ts`: sends the traces to Langfuse.

## 5. Self-Check

- A seller says "your answers were wrong this morning". Which of these can you do now: find their chat, add up their cost, or neither?
