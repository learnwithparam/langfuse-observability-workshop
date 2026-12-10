import { model } from "@bootcamp/model";
import { wrapLanguageModel } from "ai";

// Which model answers. ANALYST_MODEL is what a model change edits.
export const analystId = () => process.env.ANALYST_MODEL || "claude-sonnet-5-5";

// ANALYST_PROMPTS=short is a cheaper setup to compare: the two longest prompts, trimmed.
export const shortPrompts = () => process.env.ANALYST_PROMPTS === "short";

// How a run names itself in a trace, so two setups can be told apart.
export const setupName = () => `${analystId()}, ${shortPrompts() ? "short" : "full"} prompts`;

type Wrappable = Parameters<typeof wrapLanguageModel>[0]["model"];

// Writing SQL needs thought. Picking an intent or a sentence does not.
export function analystModel({ thinks, id = analystId() }: { thinks: boolean; id?: string }) {
  return wrapLanguageModel({
    model: model(id) as Wrappable,
    middleware: {
      specificationVersion: "v3",
      transformParams: async ({ params }) => {
        const anthropic = { ...params.providerOptions?.anthropic, effort: thinks ? "medium" : "low" };
        return { ...params, providerOptions: { ...params.providerOptions, anthropic } };
      },
    },
  });
}
