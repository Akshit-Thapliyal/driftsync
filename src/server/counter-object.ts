import { DurableObject } from 'cloudflare:workers';

type Count = { used: number; endsAt: number };

/**
 * An exact "no more than N in this period" counter.
 * Cloudflare's own rate limiter is approximate: in our test it let through most of a burst.
 */
export class CounterObject extends DurableObject {
  /** Uses up one place, or returns false when none are left. */
  async take(limit: number, periodMs: number): Promise<boolean> {
    const now = Date.now();
    const saved = this.ctx.storage.kv.get<Count>('count');
    const count = saved && saved.endsAt > now ? saved : { used: 0, endsAt: now + periodMs };
    if (count.used >= limit) return false;

    this.ctx.storage.kv.put('count', { ...count, used: count.used + 1 });
    if (count.used === 0) await this.ctx.storage.setAlarm(count.endsAt);
    return true;
  }

  /** The period is over, so leave nothing behind. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
