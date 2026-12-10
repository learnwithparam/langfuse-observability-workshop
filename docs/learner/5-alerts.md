# 5. Alerts

## 1. Hook & Goal

**The problem:** A dashboard helps only while someone looks at it. A fault at night waits until morning.

**Your goal:** Send three alerts to a team chat, then cause a fault and watch them arrive.

### New words

- **Alert.** An alert is a rule that watches one metric and speaks when it crosses a line.
- **Threshold.** The threshold is that line.
- **Window.** The window is how far back the alert looks.
- **Webhook.** A webhook is a web address that Langfuse calls when the alert changes.
- **Signature.** A signature is a code made from the message and a shared secret. It proves who sent it.

## 2. Picture & Mental Model

<!-- canvas -->
![Message your team when the app breaks.](../images/canvas/message-your-team-when-the-app-breaks.svg)

> **Shows:** A metric crosses a line, the alert calls the webhook, and Team Chat posts the message.
<!-- /canvas -->

An alert has a state: OK, warning or alert. Langfuse sends a message when the state changes, not on every check.

Each message carries a signature. Team Chat makes the same code from the secret and compares the two. A message with a wrong code is refused, so a stranger cannot post a false alarm.

This page needs Langfuse 4.95.0. `bun run setup` brings a Langfuse that is already running up to that version.

| Piece | What it shows | Why you check it |
|---|---|---|
| Alert | A rule with a metric, a line and a window | It decides when a message is sent. |
| State | OK, warning or alert | It changes when the metric crosses the line. |
| Webhook | The address Langfuse calls | It must point at Team Chat. |
| Signature | A code that proves the sender | Team Chat refuses a message with a wrong code. |

## 3. Hands-On Steps

### Step 1: Open the new alert form

In Langfuse, open **Alerts** and click **Create Alert**. When you already have an alert, the button reads **New Alert**.

Expect: the alert form opens.

**Fix if stuck:** If you do not see the button, reload the page and check that you are signed in.

### Step 2: Add the webhook

Under **Notifications**, click **Automation** and pick **Webhook**. Name it `team-chat #analyst-alerts`. The address box adds `https://` itself, so type `team-chat/hooks/langfuse`. Click **Create automation**.

Expect: Langfuse shows a secret one time. Copy it, then click **Done**.

**Fix if stuck:** If you closed the page before you copied the secret, make a new webhook.

The **Automation** form also offers Slack, PagerDuty and GitHub Actions. Your own service can take the webhook, as Team Chat does.

### Step 3: Fix the address

Open the [Automations page](http://localhost:5174/project/hcp-medinfo/automations), pick your webhook and click **Edit**. Change the address to `http://team-chat/hooks/langfuse` and save. The form still says it allows only `https`, but it saves. Team Chat runs on your machine and has no certificate.

![The webhook automation in Langfuse with its address and the signature header](../images/automation.png)

> **Shows:** The trigger is an alert. The action is a call to Team Chat, signed in the `x-langfuse-signature` header.

Expect: the automation saves with the `http` address.

**Fix if stuck:** If the form will not save, check that the address starts with `http://` and not `https://`.

### Step 4: Give Team Chat the secret

Put the secret in `.env` as `TEAM_CHAT_WEBHOOK_SECRET`. Then restart Team Chat.

```bash
bun run team-chat
```

Open http://localhost:3133 and click **analyst-alerts**.

Expect: the `analyst-alerts` channel opens in Team Chat.

**Fix if stuck:** If Team Chat refuses the alerts later, check that the secret in `.env` matches the one Langfuse showed.

### Step 5: Create the three alerts

Create them with the values in [the alert table](../../README.md#the-three-alerts). For each one, set these too.

| Setting | Value |
|---|---|
| Filter | Environment = `observability` |
| Title | the alert name from the table |
| Advanced Options, When there is no data | Treat missing data as OK |
| Advanced Options, Renotify | Off |
| Notifications | tick the box next to `team-chat #analyst-alerts` |

Set **no data** to OK. With the default, an hour with no questions counts as 0, and both "below" alerts fire.

![The Alerts list in Langfuse with one alert in the alert state and two OK](../images/alerts.png)

> **Shows:** The three alerts and the state of each.

Expect: the Alerts list shows three alerts, each with its state.

**Fix if stuck:** If an alert fires at once, check that **no data** is set to OK.

### Step 6: Break something

This is paid. It cost us US$0.25.

```bash
bun run traffic -- --incident
```

It takes away the analyst's right to read the database, asks questions, and gives the right back. Every request still succeeds.

Expect: `Customers unhappy` and `Answers failing` arrive in Team Chat. Ours took about two minutes each.

**Fix if stuck:** If nothing arrives, check that Team Chat is running and that the webhook is on.

### Step 7: Read the thread

Click **View thread** on an alert.

![An alert in Team Chat with the numbers for its window in a thread](../images/team-chat-thread.png)

> **Shows:** The numbers for the alert window, with the customers and chats that cost the most.

Click **Acknowledge**, so your team sees that someone is on it. Click **Open in Langfuse** and go to the traces.

Expect: the thread shows the numbers and the top customers.

**Fix if stuck:** If there is no thread, wait for the next check, then open the alert again.

### Step 8: Cause a spend spike

One customer sends 60 questions. This is paid, about US$1.

```bash
bun run traffic -- --burst 60
```

Expect: `Spend spike` arrives within a few minutes. It arrives only when it was not already in the alert state, so leave an hour after your last big run.

**Fix if stuck:** If it does not arrive, the alert is still in the alert state. Wait an hour, then run the burst again.

## 4. Code Pointer

- `team-chat/verify.ts`: checks the signature and the time.
- `team-chat/server.ts`: receives the alert and adds the numbers in a thread.
- `langfuse/workshop.override.yml`: allows Langfuse to call Team Chat on your machine.

## 5. Self-Check

**Question:** Your webhook failed five times in a row. Langfuse turned it off. Where do you turn it on again?

**Answer:** First make Team Chat answer again. Then open the Automations page in Langfuse and turn the webhook's trigger back on.

**Question:** Which of the three alerts stays silent when the database right is lost? Why?

**Answer:** Spend spike stays silent. Its cost does not rise when the analyst loses its right. Answers failing fires, because the answers stop being useful.
