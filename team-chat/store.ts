import { Database } from "bun:sqlite";
import type { Message } from "./messages";

// The chat's memory: one small file. A message is kept as one piece of JSON.

export type Reply = {
  author: string;
  app: boolean;
  text: string;
  // The stats reply is a small table of name and value.
  rows: [string, string][];
  createdAt: string;
};

export function openStore(path: string) {
  const db = new Database(path, { create: true });
  db.run("create table if not exists messages (id text primary key, channel text, body text)");
  db.run("create table if not exists replies (message_id text, body text)");

  const get = (id: string): Message | null => {
    const row = db.query("select body from messages where id = ?").get(id) as { body: string } | null;
    return row ? (JSON.parse(row.body) as Message) : null;
  };

  const list = (channel: string, limit = 100): Message[] => {
    const rows = db
      .query("select body from messages where channel = ? order by rowid desc limit ?")
      .all(channel, limit) as { body: string }[];
    return rows.map((row) => JSON.parse(row.body) as Message).reverse();
  };

  const replies = (messageId: string): Reply[] => {
    const rows = db.query("select body from replies where message_id = ? order by rowid").all(messageId) as {
      body: string;
    }[];
    return rows.map((row) => JSON.parse(row.body) as Reply);
  };

  const reply = (messageId: string, body: Reply) => {
    db.run("insert into replies values (?, ?)", [messageId, JSON.stringify(body)]);
  };

  // Langfuse sends a delivery again when it gets no answer. The same id is posted once.
  const add = (message: Message): boolean => {
    const done = db.run("insert or ignore into messages values (?, ?, ?)", [
      message.id,
      message.channel,
      JSON.stringify(message),
    ]);
    return done.changes === 1;
  };

  const ack = (id: string, name: string, now: string): boolean => {
    const message = get(id);
    if (!message || message.ackedBy) return false;
    db.run("update messages set body = ? where id = ?", [JSON.stringify({ ...message, ackedBy: name }), id]);
    reply(id, { author: name, app: false, text: `${name} is looking at this.`, rows: [], createdAt: now });
    return true;
  };

  return { add, get, list, replies, reply, ack, close: () => db.close() };
}

export type Store = ReturnType<typeof openStore>;
