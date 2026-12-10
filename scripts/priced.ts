// A Langfuse that has just started is still loading its model prices, and until it has, the gateway
// refuses every model. Setup waits that out. Any other error goes straight to the caller.
export async function whenPriced<T>(ask: () => Promise<T>, tries = 40, wait = 3000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await ask();
    } catch (error) {
      const loading = error instanceof Error && error.message.includes("Model is not allowed");
      if (!loading || attempt === tries) throw error;
      if (attempt === 1) console.log("Langfuse is still loading its model prices. Waiting.");
      await Bun.sleep(wait);
    }
  }
}
