import { currentSession } from "@bootcamp/auth";
import { z } from "zod";
import { recordFeedback } from "../../../agent/feedback";

const Body = z.object({ messageId: z.string().min(1).max(100), helpful: z.boolean() });

export async function POST(request: Request) {
  const session = await currentSession(request.headers);
  if (!session?.user) return new Response("Sign in first.", { status: 401 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response("Send messageId and helpful.", { status: 400 });
  const saved = await recordFeedback(body.data.messageId, session.user.id, body.data.helpful);
  return saved ? new Response(null, { status: 204 }) : new Response("Not found", { status: 404 });
}
