import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

function signature(value: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required for visitor metrics');
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function visitorForDay(cookie: string | undefined, day: string): { id: string; cookie: string; fresh: boolean } {
  if (cookie) {
    const match = /^(\d{4}-\d{2}-\d{2})\.([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(cookie);
    if (match && match[1] === day && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(match[2])) {
      const payload = `${match[1]}.${match[2]}`;
      const expected = Buffer.from(signature(payload), 'hex');
      const received = Buffer.from(match[3], 'hex');
      if (received.length === expected.length && timingSafeEqual(received, expected)) return { id: match[2], cookie, fresh: false };
    }
  }
  const id = randomUUID();
  const payload = `${day}.${id}`;
  return { id, cookie: `${payload}.${signature(payload)}`, fresh: true };
}
