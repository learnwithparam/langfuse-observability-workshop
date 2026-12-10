# Marketplace analyst

Ask about an online marketplace. An agent writes the SQL, runs it and answers, without sending a row to a model.

This app comes from ai-bootcamp. The [workshop steps](../README.md) show how it is traced, watched and alerted on.

## Run it

From the repo root, after `bun run setup`:

```bash
bun run dev
```

Open [http://localhost:3132](http://localhost:3132) and create an account.

The records are the public [Brazilian E-Commerce dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)
(CC BY-NC-SA 4.0, published by Olist). If Kaggle asks for an account, add `KAGGLE_USERNAME` and `KAGGLE_KEY` to your settings file.

## How it works

```mermaid
flowchart LR
  q[Question] --> gate{Guardrails}
  gate -->|greeting, off topic, unsafe| fixed[Fixed reply]
  gate -->|a real question| agent[SQL agent]
  agent --> run[Run the query]
  run -->|failed, up to 3 times| repair[Error agent]
  repair --> run
  run --> write[Analysis]
  write --> need{Chart needed?}
  need -->|yes| chart[Chart]
  need -->|no| done[Answer]
  chart --> done
```

- The model sees table descriptions and the shape of a result: column names, types and the row count. Never a row.
- Model-written SQL passes two walls: a parser that allows one `SELECT`, and a database account that can only read.
- The answer is written with slots, and code fills them from the rows.
- Your question text does go to the model.

## Where the observability is

| File | What it holds |
|---|---|
| `agent/agent.ts` | The one place a question becomes a trace: session, user, tags and release |
| `agent/signals.ts` | The two scores code writes on every question |
| `agent/feedback.ts` | The score a person writes with Helpful or Not helpful |
| `agent/traffic.ts` | Simulated customers, for data to watch |
| `agent/outage.ts` | The drill's incident: the analyst loses its read access, then gets it back |
| `agent/metrics.ts` | The numbers read back through the Metrics API |
| `../packages/signals/signals.ts` | The score names and the three alerts |
