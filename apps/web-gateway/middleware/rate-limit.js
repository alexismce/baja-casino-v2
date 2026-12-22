export function createRateLimit(redis, { prefix, maximum, seconds }) {
  return async function rateLimit(req, res, next) {
    const key = `${prefix}:${req.user?.id || req.ip}`;
    try {
      const count = await redis.eval(
        "local v = redis.call('INCR', KEYS[1]); if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return v",
        { keys: [key], arguments: [String(seconds)] }
      );
      if (Number(count) > maximum) return res.status(429).json({ error: 'RATE_LIMIT_EXCEEDED' });
      next();
    } catch {
      res.status(503).json({ error: 'RATE_LIMIT_UNAVAILABLE' });
    }
  };
}
