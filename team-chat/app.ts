import { join } from "node:path";
import { ALERT_CHANNEL } from "../packages/signals/signals.ts";
import { alertToMessage, type Message } from "./messages";
import type { Range } from "./metrics";
import { page, type View } from "./page";
import type { Store } from "./store";
import { verifySignature } from "./verify";

// Team Chat's addresses. server.ts gives it a store, the secret and a way to read the numbers.

export type Options = {
  store: Store;
  secret: string | undefined;
  // The numbers for one time window, as rows of name and value.
  numbers: (range: Range) => Promise<[string, string][]>;
};

const CHANNELS = [
  { name: "general", topic: "Everyday talk" },
  { name: ALERT_CHANNEL, topic: "Posted by the Langfuse automation" },
];

const FILES: Record<string, string> = {
  "/tokens.css": join(import.meta.dir, "../packages/ui/tokens.css"),
  "/page.css": join(import.meta.dir, "page.css"),
  "/client.js": join(import.meta.dir, "client.js"),
};

export function welcome(store: Store, now: string) {
  const message: Message = {
    id: "welcome",
    channel: "general",
    author: "Team Chat",
    app: true,
    severity: "NONE",
    title: "Welcome",
    text: `Alerts from Langfuse post in #${ALERT_CHANNEL}.`,
    fields: [],
    alertUrl: null,
    tracesUrl: null,
    from: null,
    to: null,
    createdAt: now,
    ackedBy: null,
    raw: "",
  };
  store.add(message);
}

export function teamChat({ store, secret, numbers }: Options) {
  const listeners = new Set<ReadableStreamDefaultController<string>>();
  const changed = () => {
    for (const listener of listeners) listener.enqueue("event: changed\ndata: 1\n\n");
  };
  const now = () => new Date().toISOString();

  // The numbers behind the alert, posted under it, so on-call does not have to go looking.
  async function explain(message: Message) {
    if (!message.from || !message.to) return;
    const reply = { author: "Analyst stats", app: true, createdAt: now() };
    try {
      const rows = await numbers({ from: message.from, to: message.to });
      store.reply(message.id, { ...reply, text: "The numbers for this window.", rows });
    } catch (error) {
      console.error("team-chat: could not read the numbers", error);
      store.reply(message.id, { ...reply, text: "The numbers could not be read.", rows: [] });
    }
    changed();
  }

  async function hook(request: Request): Promise<Response> {
    if (!secret) return new Response("The webhook secret is not set.", { status: 503 });
    const raw = await request.text();
    const header = request.headers.get("x-langfuse-signature");
    if (!verifySignature(raw, header, secret, Math.floor(Date.now() / 1000))) {
      console.log("team-chat: refused a delivery with a wrong signature");
      return new Response("Wrong signature.", { status: 401 });
    }
    let message: Message;
    try {
      message = alertToMessage(raw, ALERT_CHANNEL, now());
    } catch {
      return new Response("Not a Langfuse alert.", { status: 400 });
    }
    if (store.add(message)) {
      console.log(`team-chat: ${message.severity} ${message.title}`);
      changed();
      // Not awaited: Langfuse only needs to know the alert arrived.
      void explain(message);
    }
    return Response.json({ ok: true });
  }

  function view(url: URL): View {
    const asked = url.searchParams.get("channel");
    const channel = CHANNELS.find((c) => c.name === asked)?.name ?? ALERT_CHANNEL;
    const open = store.get(url.searchParams.get("thread") ?? "");
    return {
      channels: CHANNELS.map((c) => ({
        ...c,
        waiting: store.list(c.name).filter((m) => m.severity === "ALERT" && !m.ackedBy).length,
      })),
      channel,
      messages: store.list(channel).map((m) => ({ ...m, replyCount: store.replies(m.id).length })),
      open: open ? { message: open, replies: store.replies(open.id) } : null,
      ready: Boolean(secret),
    };
  }

  async function ack(request: Request, id: string): Promise<Response> {
    const name = String((await request.formData()).get("name") || "On-call").slice(0, 30);
    if (!store.get(id)) return new Response("No such message.", { status: 404 });
    if (store.ack(id, name, now())) changed();
    const back = `/?channel=${ALERT_CHANNEL}&thread=${encodeURIComponent(id)}`;
    return new Response(null, { status: 303, headers: { Location: back } });
  }

  function events(): Response {
    let mine: ReadableStreamDefaultController<string>;
    const stream = new ReadableStream<string>({
      start(controller) {
        mine = controller;
        listeners.add(controller);
        controller.enqueue(": connected\n\n");
      },
      cancel() {
        listeners.delete(mine);
      },
    });
    return new Response(stream.pipeThrough(new TextEncoderStream()), {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
    });
  }

  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const [, api, kind, key, action] = url.pathname.split("/");
    if (request.method === "POST") {
      if (url.pathname === "/hooks/langfuse") return hook(request);
      if (api === "api" && kind === "messages" && action === "ack")
        return ack(request, decodeURIComponent(key ?? ""));
      return new Response("Not found.", { status: 404 });
    }
    if (url.pathname === "/")
      return new Response(page(view(url)), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    const file = FILES[url.pathname];
    if (file) return new Response(Bun.file(file));
    if (url.pathname === "/events") return events();
    if (url.pathname === "/health") return Response.json({ ok: true });
    if (api === "api" && kind === "channels") return Response.json(store.list(key ?? ""));
    if (api === "api" && kind === "messages")
      return Response.json(store.replies(decodeURIComponent(key ?? "")));
    return new Response("Not found.", { status: 404 });
  };
}
