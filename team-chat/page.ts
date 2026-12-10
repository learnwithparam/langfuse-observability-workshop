import { type Message, SEVERITY_LABEL } from "./messages";
import type { Reply } from "./store";

// The whole screen, drawn on the server. client.js asks for it again when something new arrives, so
// there is one place that draws a message.

export type View = {
  channels: { name: string; topic: string; waiting: number }[];
  channel: string;
  messages: (Message & { replyCount: number })[];
  open: { message: Message; replies: Reply[] } | null;
  // false until the webhook secret is set.
  ready: boolean;
};

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Langfuse writes `code` and **bold** in its message, as Slack would show them. Escaped first.
const marked = (text: string) =>
  escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

const clock = (iso: string) =>
  `<time datetime="${escapeHtml(iso)}">${escapeHtml(iso.slice(11, 16))} UTC</time>`;

const avatar = (author: string, app: boolean) =>
  `<span class="avatar${app ? " bot" : ""}" aria-hidden="true">${escapeHtml(author.slice(0, 1))}</span>`;

const byline = (author: string, app: boolean, at: string) =>
  `<p class="byline"><b>${escapeHtml(author)}</b>${app ? '<span class="badge">APP</span>' : ""}${clock(at)}</p>`;

const outside = (url: string | null, label: string) =>
  url ? `<a class="btn" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${label}</a>` : "";

function card(message: Message, actions: string): string {
  if (message.severity === "NONE") return `<p class="plain">${escapeHtml(message.text)}</p>`;
  const fields = message.fields
    .map(([name, value]) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd></div>`)
    .join("");
  const acked = message.ackedBy
    ? `<span class="acked">Acknowledged by ${escapeHtml(message.ackedBy)}</span>`
    : `<form method="post" action="/api/messages/${encodeURIComponent(message.id)}/ack">
        <input type="hidden" name="name" value="On-call" data-who><button class="btn primary">Acknowledge</button></form>`;
  return `<div class="card ${message.severity.toLowerCase()}">
    <p class="state">${SEVERITY_LABEL[message.severity]}</p>
    <h3>${escapeHtml(message.title)}</h3>
    <p>${marked(message.text)}</p>
    <dl>${fields}</dl>
    <div class="actions">${outside(message.alertUrl, "Open alert in Langfuse")}${outside(message.tracesUrl, "Open the traces")}${acked}${actions}</div>
  </div>`;
}

function line(message: Message, actions: string): string {
  return `<article class="msg">${avatar(message.author, message.app)}<div class="body">
    ${byline(message.author, message.app, message.createdAt)}${card(message, actions)}</div></article>`;
}

function replyLine(reply: Reply): string {
  const rows = reply.rows
    .map(([name, value]) => `<tr><th scope="row">${escapeHtml(name)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join("");
  return `<article class="msg">${avatar(reply.author, reply.app)}<div class="body">
    ${byline(reply.author, reply.app, reply.createdAt)}<p class="plain">${escapeHtml(reply.text)}</p>
    ${rows ? `<table>${rows}</table>` : ""}</div></article>`;
}

function sidebar(view: View): string {
  const links = view.channels
    .map((c) => {
      const current = c.name === view.channel ? ' aria-current="page"' : "";
      const waiting = c.waiting ? `<span class="count">${c.waiting}</span>` : "";
      return `<a href="/?channel=${c.name}"${current}><span># ${c.name}</span>${waiting}</a>`;
    })
    .join("");
  return `<nav class="side" aria-label="Channels">
    <p class="workspace">Marketplace team</p>${links}
    <label class="me">You are <input id="who" value="On-call" maxlength="30" autocomplete="off"></label>
  </nav>`;
}

function main(view: View): string {
  const current = view.channels.find((c) => c.name === view.channel);
  const messages = view.messages
    .map((m) => {
      const replies = m.replyCount === 1 ? "1 reply" : `${m.replyCount} replies`;
      const thread = m.replyCount
        ? `<a class="thread-link" href="/?channel=${view.channel}&thread=${encodeURIComponent(m.id)}">View thread (${replies})</a>`
        : "";
      return line(m, thread);
    })
    .join("");
  const banner = view.ready
    ? ""
    : `<p class="banner" role="status">No alerts can arrive yet. Put the webhook secret in your env file as TEAM_CHAT_WEBHOOK_SECRET, then run bun run team-chat.</p>`;
  const note =
    view.channel === "analyst-alerts"
      ? "Only the Langfuse automation posts here"
      : "This demo chat is read only";
  return `<main class="main">
    <header><button type="button" class="menu" data-menu aria-label="Show channels">☰</button>
      <h1># ${view.channel}</h1><p>${escapeHtml(current?.topic ?? "")}</p></header>
    ${banner}
    <div class="list">${messages || '<p class="empty">No messages yet. An alert shows here the moment Langfuse sends it.</p>'}</div>
    <p class="composer">${note}</p>
  </main>`;
}

function thread(view: View): string {
  if (!view.open) return "";
  const { message, replies } = view.open;
  return `<aside class="thread" aria-label="Thread">
    <header><h2>Thread</h2><a class="btn" href="/?channel=${view.channel}">Close</a></header>
    <div class="list">${line(message, "")}${replies.map(replyLine).join("")}</div>
  </aside>`;
}

export const screen = (view: View) => `${sidebar(view)}${main(view)}${thread(view)}`;

export function page(view: View): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>#${view.channel} · Team Chat</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/page.css">
</head><body>
<div id="app" class="${view.open ? "with-thread" : ""}">${screen(view)}</div>
<script src="/client.js"></script>
</body></html>`;
}
