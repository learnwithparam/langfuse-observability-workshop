import { required } from "./model";

// What one call cost in dollars. Claude's reply states tokens, not money, so the tokens are priced
// with Langfuse's own price for the model. `bun run setup` adds the prices Langfuse lacks.

export type Usage = {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: { noCacheTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number };
};

export type PriceRow = {
  matchPattern: string;
  pricingTiers?: { isDefault: boolean; prices: Record<string, number> }[];
};

export function priceOf(rows: PriceRow[], id: string): Record<string, number> | undefined {
  const row = rows.find((each) => new RegExp(each.matchPattern.replace(/^\(\?i\)/, ""), "i").test(id));
  return row?.pricingTiers?.find((tier) => tier.isDefault)?.prices;
}

export function tokenCost(usage: Usage, price: Record<string, number>): number {
  const read = usage.inputTokenDetails?.cacheReadTokens ?? 0;
  const write = usage.inputTokenDetails?.cacheWriteTokens ?? 0;
  const fresh =
    usage.inputTokenDetails?.noCacheTokens ?? Math.max(0, (usage.inputTokens ?? 0) - read - write);
  return (
    fresh * (price.input ?? 0) +
    read * (price.cache_read_input_tokens ?? price.input ?? 0) +
    write * (price.cache_creation_input_tokens ?? price.input ?? 0) +
    (usage.outputTokens ?? 0) * (price.output ?? 0)
  );
}

export async function readPrices(): Promise<PriceRow[]> {
  const login = btoa(`${required("LANGFUSE_PUBLIC_KEY")}:${required("LANGFUSE_SECRET_KEY")}`);
  const rows: PriceRow[] = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `${required("LANGFUSE_BASE_URL")}/api/public/models?page=${page}&limit=100`,
      {
        headers: { Authorization: `Basic ${login}` },
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok) throw new Error(`Langfuse's model list answered ${response.status}.`);
    const body = (await response.json()) as { data: PriceRow[]; meta: { totalPages: number } };
    rows.push(...body.data);
    if (page >= body.meta.totalPages) return rows;
  }
}

let prices: Promise<PriceRow[]> | undefined;

export async function costOf(id: string, usage: Usage): Promise<number> {
  prices ??= readPrices().catch((error) => {
    prices = undefined;
    throw error;
  });
  const price = priceOf(await prices, id);
  // A spending cap that counts nothing would be no cap, so an unpriced model is an error.
  if (!price) throw new Error(`Langfuse has no price for ${id}. Add it under Settings, Models.`);
  return tokenCost(usage, price);
}
