import { describe, expect, test } from "bun:test";
import { teamChat } from "./app";
import { alertToMessage, SEVERITY_LABEL } from "./messages";
import { openStore } from "./store";
import { sign, verifySignature } from "./verify";

const SECRET = "test-secret";
const NOW = 1_800_000_000;

const alert = (id: string, severity = "ALERT") =>
  JSON.stringify({
    id,
    type: "monitor-alert",
    apiVersion: "v1",
    payload: {
      message: { title: "Spend spike", body: "<b>cost</b> is **high**, `$1`" },
      severity,
      window: "1h",
      fromTimestamp: "2026-12-10T10:00:00.000Z",
      toTimestamp: "2026-12-10T11:00:00.000Z",
      permalink: "http://localhost:5174/alert",
      dataPermalink: "javascript:alert(1)",
      metricValue: 0.612345,
      thresholdOperator: "GT",
      alertThreshold: 0.5,
      somethingNew: "kept",
    },
  });

describe("the signature", () => {
  const raw = alert("a");
  const header = sign(raw, SECRET, NOW);

  test("accepts what the secret signed", () => {
    expect(verifySignature(raw, header, SECRET, NOW + 10)).toBe(true);
  });

  test.each([
    ["a changed body", `${raw} `, header, NOW],
    ["another secret", raw, sign(raw, "other", NOW), NOW],
    ["an old delivery", raw, header, NOW + 301],
    ["no header", raw, null, NOW],
    ["a broken header", raw, "t=1,v1=abc", NOW],
  ])("refuses %s", (_what, body, given, now) => {
    expect(verifySignature(body, given, SECRET, now)).toBe(false);
  });
});

describe("the message", () => {
  test("carries the title, the numbers and only web links", () => {
    const message = alertToMessage(alert("a"), "analyst-alerts", "2026-12-10T11:00:00.000Z");
    expect(message.title).toBe("Spend spike");
    expect(message.fields).toEqual([
      ["Measured", "0.6123"],
      ["Alerts when", "above 0.5"],
      ["Window", "1h"],
    ]);
    expect(message.alertUrl).toBe("http://localhost:5174/alert");
    expect(message.tracesUrl).toBeNull();
    expect(message.raw).toContain("somethingNew");
  });

  test.each(["ALERT", "WARNING", "OK", "NO_DATA"])("keeps the severity %s", (severity) => {
    const message = alertToMessage(alert("a", severity), "analyst-alerts", "now");
    expect(SEVERITY_LABEL[message.severity]).not.toBe("");
  });
});

function chat(secret: string | undefined = SECRET) {
  const store = openStore(":memory:");
  const handle = teamChat({ store, secret, numbers: async () => [["Questions", "7"]] });
  const send = (path: string, init?: RequestInit) => handle(new Request(`http://chat${path}`, init));
  const deliver = (raw: string, header = sign(raw, SECRET, Math.floor(Date.now() / 1000))) =>
    send("/hooks/langfuse", { method: "POST", body: raw, headers: { "x-langfuse-signature": header } });
  const read = async (path: string) => (await send(path)).text();
  return { store, send, deliver, read };
}

describe("Team Chat", () => {
  test("posts a signed alert once, with the numbers in its thread", async () => {
    const { store, deliver, read } = chat();
    expect((await deliver(alert("a"))).status).toBe(200);
    expect((await deliver(alert("a"))).status).toBe(200);
    await Bun.sleep(0);
    expect(store.list("analyst-alerts").length).toBe(1);
    expect(store.replies("a")[0]?.rows).toEqual([["Questions", "7"]]);

    const html = await read("/?channel=analyst-alerts&thread=a");
    expect(html).toContain("Spend spike");
    expect(html).toContain("&#60;b&#62;cost");
    expect(html).toContain("<strong>high</strong>, <code>$1</code>");
    expect(html).toContain("View thread (1 reply)");
    expect(html).toContain("Only the Langfuse automation posts here");
    expect(html).not.toContain("javascript:alert");
    expect(html).not.toContain("No alerts can arrive yet");
  });

  test("refuses an unsigned delivery and posts nothing", async () => {
    const { store, deliver } = chat();
    expect((await deliver(alert("a"), "t=1,v1=nope")).status).toBe(401);
    expect(store.list("analyst-alerts")).toEqual([]);
  });

  test("says what to do while the secret is missing", async () => {
    const { deliver, read } = chat("");
    expect((await deliver(alert("a"))).status).toBe(503);
    expect(await read("/")).toContain("TEAM_CHAT_WEBHOOK_SECRET");
  });

  test("acknowledges an alert once", async () => {
    const { store, send, deliver } = chat();
    await deliver(alert("a"));
    const body = () => new URLSearchParams({ name: "Asha" });
    const first = await send("/api/messages/a/ack", { method: "POST", body: body() });
    expect(first.status).toBe(303);
    await send("/api/messages/a/ack", { method: "POST", body: body() });
    expect(store.get("a")?.ackedBy).toBe("Asha");
    expect(store.replies("a").filter((r) => r.author === "Asha").length).toBe(1);
  });
});
