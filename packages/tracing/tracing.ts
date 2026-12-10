import { required } from "@bootcamp/model";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { LangfuseVercelAiSdkIntegration } from "@langfuse/vercel-ai-sdk";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { registerTelemetry } from "ai";

// Sends every model call to Langfuse, so each run can be opened and read there.
// The web server (instrumentation.ts) and every script that asks the model call startTracing() once.
// Model calls name themselves with: telemetry: { functionId: "<what it does>" }

let provider: NodeTracerProvider | undefined;

export function startTracing(): void {
  if (provider) return;
  provider = new NodeTracerProvider({
    spanProcessors: [
      new LangfuseSpanProcessor({
        publicKey: required("LANGFUSE_PUBLIC_KEY"),
        secretKey: required("LANGFUSE_SECRET_KEY"),
        baseUrl: required("LANGFUSE_BASE_URL"),
        // Its own environment, so this workshop's traces stay apart from other apps in the same project.
        environment: process.env.LANGFUSE_TRACING_ENVIRONMENT || "observability",
      }),
    ],
  });
  provider.register();
  registerTelemetry(new LangfuseVercelAiSdkIntegration());
}

// A script ends before the spans are sent on their own, so it waits here.
export async function flushTracing(): Promise<void> {
  await provider?.forceFlush();
}
