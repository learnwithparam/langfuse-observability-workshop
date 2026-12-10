"use client";

import { ErrorPrimitive, MessagePrimitive, useAuiState } from "@assistant-ui/react";
import { MarkdownText } from "@bootcamp/ui/parts";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import type { AnalystData } from "../rules/parts";
import { ChartView } from "./Chart";
import { QueryCard } from "./QueryCard";
import { RouteMap } from "./RouteMap";

export function UserMessage() {
  return (
    <MessagePrimitive.Root className="turn-question">
      <MessagePrimitive.Parts />
    </MessagePrimitive.Root>
  );
}

function AnswerText() {
  return (
    <div className="answer-text">
      <MarkdownText />
    </div>
  );
}

type DataPart = { type: string; name?: string; data?: unknown };

function dataOf<Name extends keyof AnalystData>(parts: readonly DataPart[], name: Name) {
  return parts
    .filter((part) => part.type === "data" && part.name === name)
    .map((part) => part.data as AnalystData[Name]);
}

type Sent = "no" | "sending" | "yes" | "failed";

// The person's own verdict. It becomes the user_feedback score on this answer's trace.
function Feedback({ messageId }: { messageId: string }) {
  const [sent, setSent] = useState<Sent>("no");
  const send = async (helpful: boolean) => {
    setSent("sending");
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messageId, helpful }),
    }).catch(() => null);
    setSent(response?.ok ? "yes" : "failed");
  };
  if (sent === "yes") return <p className="feedback">Thanks for telling us.</p>;
  const busy = sent === "sending";
  return (
    <div className="feedback">
      <button type="button" className="button button-quiet" disabled={busy} onClick={() => send(true)}>
        <ThumbsUp aria-hidden /> Helpful
      </button>
      <button type="button" className="button button-quiet" disabled={busy} onClick={() => send(false)}>
        <ThumbsDown aria-hidden /> Not helpful
      </button>
      {sent === "failed" ? <span role="alert">That did not save. Try again.</span> : null}
    </div>
  );
}

// One answer, laid out the same way every time: the route taken, the answer, its queries, its chart.
export function AssistantMessage() {
  const parts = useAuiState((state) => state.message.parts) as readonly DataPart[];
  const [timeline] = dataOf(parts, "timeline");
  const [chart] = dataOf(parts, "chart");
  const [trace] = dataOf(parts, "trace");
  const messageId = useAuiState((state) => state.message.id);
  return (
    <MessagePrimitive.Root className="turn-answer">
      {timeline ? <RouteMap timeline={timeline} /> : <p className="running">Reading the question...</p>}
      <MessagePrimitive.Parts components={{ Text: AnswerText }} />
      {dataOf(parts, "query").map((query) => (
        <QueryCard key={query.id} query={query} />
      ))}
      {chart ? <ChartView chart={chart} /> : null}
      {trace ? <Feedback messageId={messageId} /> : null}
      <MessagePrimitive.Error>
        <ErrorPrimitive.Root className="chat-error" role="alert">
          <ErrorPrimitive.Message />
        </ErrorPrimitive.Root>
      </MessagePrimitive.Error>
    </MessagePrimitive.Root>
  );
}
