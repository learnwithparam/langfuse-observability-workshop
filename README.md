# Langfuse observability workshop

## Objective
Your AI app is live. Finance says the AI bill went up overnight. A customer says the answers stopped making sense. You can open one run of the app, but you cannot say who it was, which chat it was, or since when.

In this workshop you fix that with [Langfuse](https://langfuse.com) alone. You put the customer and the chat on every run. You group what people ask. You watch cost, speed and quality on one page. When a number goes wrong, a message arrives in your team chat.

### New words

- **Trace.** A trace is the record of one run of the app.
- **Session.** A session is the set of traces from one chat.
- **Score.** A score is a value that you attach to a trace, such as `answered` = 1.
- **Metric.** A metric is a number that counts or adds up many traces, such as total cost.
- **Threshold.** A threshold is the line that a metric must not cross.
- **Window.** The window is how far back an alert looks.
- **Webhook.** A webhook is a web address that Langfuse calls when something happens.
- **Signature.** A signature is a code that proves who sent a message.

## Who it is for
- This is for engineers with an AI app in production, or close to it.
- This is for product managers who want to know what customers ask, and where the app fails them.
- This is not for you if you want tests that run before a release. The [AI evals workshop](https://github.com/learnwithparam/ai-evals-workshop) covers that.

## The two apps

| App | What it does | Address |
|---|---|---|
| Marketplace analyst | A seller asks about orders, and it answers with a table or a chart | http://localhost:3132 |
| Team Chat | Shows the alerts that Langfuse sends, with the numbers in a thread | http://localhost:3133 |

Team Chat stands in for Slack so the workshop runs on a laptop with no accounts. In your team you point the same webhook at Slack, PagerDuty or your own service.

![Team Chat with three alert messages from Langfuse](docs/images/team-chat-alerts.png)

> **Shows:** Each alert is one message with its state, its numbers and a link back to Langfuse.

## Before you start
- Make sure [Docker](https://docs.docker.com/get-docker/) is running.
- You need [Bun](https://bun.sh) 1.3 or newer.
- You need an Anthropic key. The analyst runs on it, through the Langfuse AI gateway.
- You need an OpenRouter key for Topics. Everything else works without it.

Every request sent to an AI model costs money.

## Run it

1. Clone the repo and install the packages.

```bash
git clone https://github.com/learnwithparam/langfuse-observability-workshop.git
cd langfuse-observability-workshop
bun install
```

2. Set up Langfuse, the database and Team Chat.

```bash
bun run setup
```

Expect: the first time, it writes `.env` and stops. Put your two keys in `.env` and run it again. It ends with `Done.`

3. Check that everything is ready.

```bash
bun run doctor
```

Expect: the last line starts with `Ready.` If a line says `FAIL`, the line under it says what to do.

4. Start the analyst and open http://localhost:3132.

```bash
bun run dev
```

Langfuse is at http://localhost:5174. Sign in with `learner@workshop.local` and `workshop-password`. These are local demo values.

If the [AI evals workshop](https://github.com/learnwithparam/ai-evals-workshop) already runs on this machine, setup uses the same Langfuse. This workshop writes to its own environment, `observability`, so the data stays apart.

## Learner pages

1. [The problem](docs/learner/1-the-problem.md): a trace with no customer and no chat.
2. [Trace it right](docs/learner/2-trace-it-right.md): sessions, users, tags, release and cost.
3. [What people ask](docs/learner/3-topics.md): Langfuse Topics.
4. [Monitor](docs/learner/4-monitor.md): scores, a dashboard and the Metrics API.
5. [Alerts](docs/learner/5-alerts.md): a signed webhook and three alerts.
6. [Take it home](docs/learner/6-take-home.md): your own app and your own channels.

## The commands

| Command | What it does | Paid |
|---|---|---|
| `bun run doctor` | Checks your laptop, and says how to fix each fault | no |
| `bun run setup` | Starts Langfuse, the database and Team Chat | one tiny call |
| `bun run dev` | Starts the analyst | per question |
| `bun run traffic` | Simulated customers ask questions and click Helpful or Not helpful | yes |
| `bun run metrics` | Prints the numbers from the Langfuse Metrics API | no |
| `bun run team-chat` | Restarts Team Chat after you paste the webhook secret | no |
| `bun run prove` | Checks the whole path, from a question to Team Chat | yes |
| `bun run check` | Runs every check that needs no model | no |

## The three alerts

| Alert | Data | Metric | Warning | Alert at | Window |
|---|---|---|---|---|---|
| Spend spike | Observations | Sum of Total cost | above 0.5 | above 0.75 | 1 hour |
| Answers failing | Scores (boolean) | Average of Value, Name = answered | below 0.9 | below 0.8 | 15 minutes |
| Customers unhappy | Scores (boolean) | Average of Value, Name = user_feedback | below 0.7 | below 0.5 | 15 minutes |

The first one uses a number that Langfuse measures by itself. The second uses a score that our code sets. The third uses a score that a person sets with a click.

## What we measured

We ran this on 10 Dec 2026 with Claude models on one laptop. The first runs used Langfuse 4.92.0. We then moved to 4.95.0 and ran `bun run prove`, the setup and an outage again.

| What | Result |
|---|---|
| One round of `bun run traffic` | 40 questions, US$0.63 |
| One run of `bun run prove` | 6 questions, US$0.10 |
| Cost of one question | about US$0.018 |
| 95 out of 100 answers arrived within | 15.6 seconds |
| `Customers unhappy` arrived after the outage started | 1 minute 36 seconds |
| `Answers failing` arrived after the outage started | 2 minutes 5 seconds |
| One run of `bun run traffic -- --burst 60` | US$0.99, in under 3 minutes |
| `Spend spike` warning arrived after the burst started | 2 minutes 21 seconds |
| `Spend spike` alert arrived after the burst started | 3 minutes 21 seconds |

The outage drill takes away the analyst's right to read the database. Every request still succeeds, so no error count moves. Only the two scores show it.

## Check

```bash
bun run check
```

Expect: `All checks passed.`

It checks the types, the code style, the tests and the writing. It also checks that the alert table above matches the code.

## Limits

- Langfuse has no public API for alerts or webhooks, so you create them on screen.
- The course pins Langfuse 4.95.0. `bun run setup` moves a Langfuse already running on your machine to it and keeps its data.
- A webhook must use port 80 or 443. A private address must be on the allowed list, and `bun run setup` adds Team Chat to it.
- Topics needs an embedding model, which Anthropic does not offer. It uses your OpenRouter key.
- Team Chat keeps its messages in a local file and has no sign-in. It is a demo.
- Normal traffic can post a short `Answers failing` warning. Some questions reach the app's spending limit and count as unanswered. In our run that was 8 of 186 saved answers.
