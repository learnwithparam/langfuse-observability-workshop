# 6. Take it home

## 1. Hook & Goal

**The problem:** This was our app. Yours has its own customers and its own way to fail.

**Your goal:** Add the same signals to your app, one at a time.

### New words

- **Incident.** An incident is a fault that your customers feel.

## 2. Picture & Mental Model

<!-- canvas -->
![Add the same signals to your own app.](../images/canvas/add-the-same-signals-to-your-own-app.svg)

> **Shows:** Your app brings in the trace values, then one score, one dashboard and one alert.
<!-- /canvas -->

Work in this order. Each step is useful before you start the next.

| Step | What you add | Why it comes here |
|---|---|---|
| 1 | `sessionId`, `userId` and a release name on every trace | You cannot find a chat or a customer without them. |
| 2 | One score that code can set | It says if the app did its job, on every run. |
| 3 | The person's Helpful click | It shows what the customer thought. |
| 4 | One dashboard | It puts cost, speed and quality on one page. |
| 5 | One alert on cost, and one on your own score | It tells you when to look, without a watch. |

## 3. Hands-On Steps

### Step 1: Write your one score

Finish this line for your app: "The run did its job when ...". If code can check it, make it a score.

Expect: you have one sentence that ends with a check code can run.

**Fix if stuck:** If code cannot check it, pick a smaller part of the run, such as one step.

### Step 2: Pick your lines

Run `bun run metrics`, or the same queries on your data, for a normal week. Set the warning a little past normal. Set the alert where you want to be woken.

Expect: you have a number for a normal week, and a warning line above it.

**Fix if stuck:** If `bun run metrics` prints nothing, check that Langfuse is running and that you asked questions this week.

### Step 3: Point the webhook at your team

Pick Slack or PagerDuty in the same **Automation** form. Send the first alert to a quiet channel and watch it for a week.

Expect: the first alert arrives in the quiet channel.

**Fix if stuck:** If nothing arrives, check that the webhook is on and that it points at the right channel.

### Step 4: Compare releases

Change `ANALYST_RELEASE` when you ship a change. Then group your dashboard by release, and see which one costs more or fails more.

Expect: the dashboard shows one line for each release.

**Fix if stuck:** If one release has no data, check that `ANALYST_RELEASE` was set before you asked questions.

### Step 5: Come back to Topics

Topics keeps reading new traces and costs money each time. Look at it once a week, or turn the map off.

Expect: you know how often you will read the map, or that you turned it off.

**Fix if stuck:** If the cost keeps climbing, turn the map off until you need it.

## 4. Code Pointer

- `packages/signals/signals.ts`: copy this file first, and change the names to yours.

## 5. Self-Check

**Question:** Who gets your first alert at 3 in the morning, and what do they do with it?

**Answer:** Name the person on call in your team. They read the thread, click Acknowledge, then open the traces in Langfuse.
