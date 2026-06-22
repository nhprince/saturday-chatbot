import type { Env, RateLimitInfo } from './types';

export async function checkRateLimit(
  env: Env,
  ip: string
): Promise<RateLimitInfo> {
  const now = Date.now();
  const minuteKey = `ratelimit:minute:${ip}`;
  const dayKey = `ratelimit:day:${ip}`;

  const perMinute = parseInt(env.RATE_LIMIT_PER_MINUTE || '10', 10);
  const perDay = parseInt(env.RATE_LIMIT_PER_DAY || '200', 10);

  // Get current counts
  const [minuteCountStr, dayCountStr] = await Promise.all([
    env.CHAT_KV.get(minuteKey),
    env.CHAT_KV.get(dayKey),
  ]);

  const minuteCount = parseInt(minuteCountStr || '0', 10);
  const dayCount = parseInt(dayCountStr || '0', 10);

  // Check day limit first (stricter)
  if (dayCount >= perDay) {
    return { allowed: false, remaining: 0, resetAt: now + 86400000 };
  }

  // Check minute limit
  if (minuteCount >= perMinute) {
    return { allowed: false, remaining: 0, resetAt: now + 60000 };
  }

  // Increment counters
  await Promise.all([
    env.CHAT_KV.put(minuteKey, String(minuteCount + 1), { expirationTtl: 60 }),
    env.CHAT_KV.put(dayKey, String(dayCount + 1), { expirationTtl: 86400 }),
  ]);

  return {
    allowed: true,
    remaining: Math.min(perMinute - minuteCount - 1, perDay - dayCount - 1),
    resetAt: now + 60000,
  };
}
