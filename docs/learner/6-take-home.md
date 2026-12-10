# 6. Take it home

## 1. Hook & Goal

**The problem:** This was our app. Yours has its own customers and its own way to fail.

**Your goal:** Add the same signals to your app, one at a time.

### New words

- **Incident.** An incident is a fault that your customers feel.

## 2. Picture & Mental Model

Work in this order. Each step is useful before you start the next.

1. Put `sessionId`, `userId` and a release name on every trace.
2. Add one score that code can set, for "did the app do its job".
3. Let the person say if the answer helped.
4. Build one dashboard.
5. Add one alert on cost and one on your own score.

## 3. Hands-On Steps

### Step 1: Write your one score

Finish this line for your app: "The run did its job when ...". If code can check it, make it a score.

### Step 2: Pick your lines

Run `bun run metrics`, or the same queries on your data, for a normal week. Set the warning a little past normal. Set the alert where you want to be woken.

### Step 3: Point the webhook at your team

Pick Slack or PagerDuty in the same **Automation** form. Send the first alert to a quiet channel and watch it for a week.

### Step 4: Compare releases

Change `ANALYST_RELEASE` when you ship a change. Then group your dashboard by release, and see which one costs more or fails more.

### Step 5: Come back to Topics

Topics keeps reading new traces and costs money each time. Look at it once a week, or turn the map off.

## 4. Code Pointer

- `packages/signals/signals.ts`: copy this file first, and change the names to yours.

## 5. Self-Check

- Who gets your first alert at 3 in the morning, and what do they do with it?
