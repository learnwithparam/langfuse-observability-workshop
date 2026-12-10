import { SCORES } from "@bootcamp/signals";
import { environment, scores } from "@bootcamp/tracing";
import { messageOf } from "../db/queries";

// A person's Helpful or Not helpful, written as a score on the trace of that answer.

export type FeedbackScore = {
  id: string;
  traceId: string;
  name: string;
  value: 0 | 1;
  dataType: "BOOLEAN";
  environment: string;
};

async function sendScore(score: FeedbackScore) {
  scores().create(score);
  await scores().flush();
}

// Returns false when the message is not this user's answer.
export async function recordFeedback(
  messageId: string,
  userId: string,
  helpful: boolean,
  send: (score: FeedbackScore) => Promise<void> = sendScore,
): Promise<boolean> {
  const message = await messageOf(messageId, userId);
  const part = message?.parts.find((each) => each.type === "data-trace");
  const traceId = (part?.data as { traceId?: string } | undefined)?.traceId;
  if (!traceId) return false;
  // The same id every time, so a second click replaces the first score.
  await send({
    id: `feedback-${messageId}`,
    traceId,
    name: SCORES.helpful.name,
    value: helpful ? 1 : 0,
    dataType: SCORES.helpful.dataType,
    environment: environment(),
  });
  return true;
}
