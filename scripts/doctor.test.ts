import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PORTS, portsIn, report, running, settings, versionAtLeast } from "./doctor-checks";

const COMPOSE = ["langfuse/docker-compose.yml", "langfuse/workshop.override.yml", "compose.yaml"];

// The ports a compose file puts on the laptop, by service. A default such as ${PORT:-3031} counts as 3031.
function published(file: string): Map<string, number[]> {
  const found = new Map<string, number[]>();
  let service = "";
  for (const line of readFileSync(file, "utf8").split("\n")) {
    service = line.match(/^ {2}([a-z-]+):\s*$/)?.[1] ?? service;
    const port = line
      .replace(/\$\{[A-Z_]+:-(\d+)\}/g, "$1")
      .match(/^\s+- "?(?:[\d.]+:)?(\d{4,5}):\d+"?\s*$/)?.[1];
    if (port) found.set(service, [...(found.get(service) ?? []), Number(port)]);
  }
  return found;
}

test("the doctor checks every port the compose files use", () => {
  // A later file replaces the ports of a service, as `ports: !override` does.
  const all = new Map(COMPOSE.flatMap((file) => [...published(file)]));
  const wanted = [...all].flatMap(([container, ports]) => ports.map((port) => `${container} ${port}`));
  expect(PORTS.map((row) => `${row.container} ${row.port}`).sort()).toEqual(wanted.sort());
});

test("versions compare by number, not by letter", () => {
  expect(versionAtLeast("1.10.0", "1.3.0")).toBe(true);
  expect(versionAtLeast("v2.24.4-desktop.1", "2.24.4")).toBe(true);
  expect(versionAtLeast("2.24.3", "2.24.4")).toBe(false);
});

test("a setting is read without its quotes, and an empty one stays empty", () => {
  expect(settings('# note\nA=one\nB="two"\nC=\n')).toEqual({ A: "one", B: "two", C: "" });
});

test("only our own containers count as ours", () => {
  const list = [
    "langfuse-redis-1\t127.0.0.1:6379->6379/tcp",
    "other-langfuse-web-1\t0.0.0.0:5174->3000/tcp",
  ].join("\n");
  expect(portsIn(list, "redis")).toEqual([6379]);
  expect(running(list, "langfuse-web")).toBe(false);
});

test("one missing part means not ready, and an optional part does not", () => {
  const good = { ok: true, says: "Bun", fix: "" };
  const bad = { ok: false, says: "Docker", fix: "Start Docker Desktop." };
  expect(report([good, bad]).ready).toBe(false);
  expect(report([good, bad]).lines.join("\n")).toContain("Do this: Start Docker Desktop.");
  expect(report([good, { ...bad, optional: true }]).ready).toBe(true);
});
