// The web apps in this repo. Sign-in and the dev command read their ports from here.

export type Idea = "rag" | "multi-agent" | "graph" | "boundary";

export type Product = {
  folder: string;
  slug: string;
  title: string;
  job: string;
  // The product's web port, from 3101. A product that runs only in a terminal has none, and names its command.
  port?: number;
  command?: string;
  ideas: Idea[];
};

export const GALLERY_PORT = 3100;

export const PRODUCTS: Product[] = [
  {
    folder: "13-marketplace-analyst",
    slug: "marketplace-analyst",
    title: "Marketplace analyst",
    job: "Answer a marketplace team's questions with SQL over its own orders, without sending a row to the model.",
    port: 3132,
    ideas: ["rag", "multi-agent", "graph", "boundary"],
  },
];

export const ALL_PORTS = [GALLERY_PORT, ...PRODUCTS.flatMap((product) => product.port ?? [])];

export function findProduct(slug: string): Product {
  const product = PRODUCTS.find((each) => each.slug === slug);
  if (!product) {
    const known = PRODUCTS.map((each) => each.slug).join(", ");
    throw new Error(`No product called "${slug}". Known products: ${known}.`);
  }
  return product;
}

// The port a web product listens on. A terminal product has no port, so asking for one is a mistake in the code.
export function portOf(slug: string): number {
  const product = findProduct(slug);
  if (product.port === undefined)
    throw new Error(`${product.title} runs in a terminal, not on a port. Start it with: ${product.command}`);
  return product.port;
}
