// A Langfuse alert, turned into a chat message. Nothing of the delivery is dropped: it is all in raw.

export type Severity = "ALERT" | "WARNING" | "OK" | "NO_DATA" | "NONE";

export const SEVERITY_LABEL: Record<Severity, string> = {
  ALERT: "Alert",
  WARNING: "Warning",
  OK: "Back to normal",
  NO_DATA: "No data",
  NONE: "",
};

export type Message = {
  id: string;
  channel: string;
  author: string;
  app: boolean;
  severity: Severity;
  title: string;
  text: string;
  fields: [string, string][];
  alertUrl: string | null;
  tracesUrl: string | null;
  from: string | null;
  to: string | null;
  createdAt: string;
  ackedBy: string | null;
  raw: string;
};

type AlertBody = {
  id: string;
  type: string;
  payload: {
    message: { title: string; body: string };
    severity: string;
    window: string;
    fromTimestamp: string;
    toTimestamp: string;
    permalink?: string;
    dataPermalink?: string;
    metricValue?: number | null;
    thresholdOperator?: string;
    alertThreshold?: number;
  };
};

const SIGNS: Record<string, string> = { GT: "above", GTE: "at or above", LT: "below", LTE: "at or below" };

// A link from outside is only ever followed when it is a web address.
const link = (url: string | undefined) => (url && /^https?:\/\//.test(url) ? url : null);

const rounded = (value: number) => String(Math.round(value * 10_000) / 10_000);

export function alertToMessage(raw: string, channel: string, now: string): Message {
  const body = JSON.parse(raw) as AlertBody;
  const alert = body.payload;
  if (body.type !== "monitor-alert" || !body.id || !alert?.message?.title)
    throw new Error("This is not a Langfuse alert.");
  const severity = alert.severity in SEVERITY_LABEL ? (alert.severity as Severity) : "NONE";
  const fields: [string, string][] = [];
  if (typeof alert.metricValue === "number") fields.push(["Measured", rounded(alert.metricValue)]);
  if (typeof alert.alertThreshold === "number") {
    const sign = SIGNS[alert.thresholdOperator ?? ""] ?? alert.thresholdOperator ?? "";
    fields.push(["Alerts when", `${sign} ${rounded(alert.alertThreshold)}`.trim()]);
  }
  fields.push(["Window", alert.window]);
  return {
    id: body.id,
    channel,
    author: "Langfuse Alerts",
    app: true,
    severity,
    title: alert.message.title,
    text: alert.message.body,
    fields,
    alertUrl: link(alert.permalink),
    tracesUrl: link(alert.dataPermalink),
    from: alert.fromTimestamp ?? null,
    to: alert.toTimestamp ?? null,
    createdAt: now,
    ackedBy: null,
    raw,
  };
}
