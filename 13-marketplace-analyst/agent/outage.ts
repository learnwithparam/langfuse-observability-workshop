import { sql } from "drizzle-orm";
import { db } from "../db/queries";

// The incident in the drill: a database change takes away the analyst's right to read the records.
// Nothing crashes and every request still answers 200. Only the scores say something is wrong.

export async function cutAccess() {
  await db.execute(sql`revoke select on all tables in schema marketplace from marketplace_reader`);
}

export async function restoreAccess() {
  await db.execute(sql`grant select on all tables in schema marketplace to marketplace_reader`);
}
