import { required } from "@bootcamp/model";
import { ENVIRONMENT } from "@bootcamp/signals";
import { LangfuseClient } from "@langfuse/client";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { LangfuseVercelAiSdkIntegration } from "@langfuse/vercel-ai-sdk";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { registerTelemetry } from "ai";

// Sends every model call to Langfuse, so each run can be opened and read there.
// The web server (instrumentation.ts) and every script that asks the model call startTracing() once.
// Model calls name themselves with: telemetry: { functionId: "<what it does>" }

let provider: NodeTracerProvider | undefined;
let client: LangfuseClient | undefined;

// Its own environment, so this workshop's traces stay apart from other apps in the same project.
export const environment = () => process.env.LANGFUSE_TRACING_ENVIRONMENT || ENVIRONMENT;

// Scores go over Langfuse's own API, not with the spans.
export function scores() {
  client ??= new LangfuseClient();
  return client.score;
}

export function startTracing(): void {
  if (provider) return;
  provider = new NodeTracerProvider({
    spanProcessors: [
      new LangfuseSpanProcessor({
        publicKey: required("LANGFUSE_PUBLIC_KEY"),
        secretKey: required("LANGFUSE_SECRET_KEY"),
        baseUrl: required("LANGFUSE_BASE_URL"),
        environment: environment(),
      }),
    ],
  });
  provider.register();
  registerTelemetry(new LangfuseVercelAiSdkIntegration());
}

// A script ends before the spans are sent on their own, so it waits here.
export async function flushTracing(): Promise<void> {
  await provider?.forceFlush();
  await client?.flush();
}
