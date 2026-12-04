import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimitCounters } from "@/db/schema";

/**
 * Fixed-window counters in PostgreSQL, not in process memory.
 * The atomic upsert makes concurrent requests count exactly once and survives
 * redeploys / multiple app instances. Old windows are pruned opportunistically.
 * Fails CLOSED: if the database is unavailable, the protected action is refused.
 */
export async function rateLimit(key: string, limit = 8, windowMs = 60_000): Promise<boolean> {
  const safeKey = key.trim().slice(0, 400);
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  try {
    const rows = await db
      .insert(rateLimitCounters)
      .values({ key: safeKey, windowStart, count: 1, updatedAt: now })
      .onConflictDoUpdate({
        target: rateLimitCounters.key,
        set: {
          windowStart: sql`case when ${rateLimitCounters.windowStart} = ${windowStart} then ${rateLimitCounters.windowStart} else ${windowStart} end`,
          count: sql`case when ${rateLimitCounters.windowStart} = ${windowStart} then ${rateLimitCounters.count} + 1 else 1 end`,
          updatedAt: now,
        },
      })
      .returning({ count: rateLimitCounters.count });
    if (Math.random() < 0.01) {
      await db.delete(rateLimitCounters).where(lt(rateLimitCounters.windowStart, new Date(now.getTime() - 86_400_000)));
    }
    return (rows[0]?.count ?? 1) <= Math.max(1, limit);
  } catch {
    return false;
  }
}