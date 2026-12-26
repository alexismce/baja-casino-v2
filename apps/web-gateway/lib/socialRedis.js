export async function saveLoungeMessage(redis, { userId, displayName, rawText }) {
  const text = String(rawText ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!text || text.length > 240) {
    throw Object.assign(new Error('Invalid message length'), { code: 'INVALID_MESSAGE' });
  }
  const rlKey = `rl:chat:${userId}`;
  const count = await redis.incr(rlKey);
  if (count === 1) await redis.expire(rlKey, 10);
  if (count > 5) throw Object.assign(new Error('Rate limit exceeded'), { code: 'RATE_LIMITED' });

  const id = await redis.incr('chat:room:lounge:seq');
  const msg = { id, userId, displayName, text, ts: Date.now() };
  const multi = redis.multi();
  multi.lPush('chat:room:lounge:messages', JSON.stringify(msg));
  multi.lTrim('chat:room:lounge:messages', 0, 99);
  await multi.exec();
  return msg;
}
