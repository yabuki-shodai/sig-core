import { UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

function matches(header: string | undefined, token: string | undefined) {
  if (!token || !header) return false;
  const expected = Buffer.from('Bearer ' + token);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function requireAdmin(auth: string | undefined) {
  if (!matches(auth, process.env.WALLET_ADMIN_TOKEN))
    throw new UnauthorizedException();
}

export function requireRead(auth: string | undefined) {
  if (!matches(auth, process.env.WALLET_READ_TOKEN)) requireAdmin(auth);
}
