import { createHmac, timingSafeEqual } from "node:crypto";

// Anyone who knows the address could post a fake alert. Langfuse signs each delivery with the
// secret of the automation, in the header `x-langfuse-signature: t=<seconds>,v1=<hex>`.

export function sign(raw: string, secret: string, seconds: number): string {
  const v1 = createHmac("sha256", secret).update(`${seconds}.${raw}`).digest("hex");
  return `t=${seconds},v1=${v1}`;
}

export function verifySignature(
  raw: string,
  header: string | null,
  secret: string,
  nowSeconds: number,
  toleranceSeconds = 300,
): boolean {
  const found = header?.match(/^t=(\d+),v1=([0-9a-f]{64})$/);
  if (!found) return false;
  const seconds = Number(found[1]);
  // An old delivery that somebody recorded and sends again is refused.
  if (Math.abs(nowSeconds - seconds) > toleranceSeconds) return false;
  const expected = Buffer.from(sign(raw, secret, seconds));
  const given = Buffer.from(header as string);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
