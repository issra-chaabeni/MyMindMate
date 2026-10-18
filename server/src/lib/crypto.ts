import crypto from 'node:crypto';

/** URL-safe random token. The raw value is only ever sent to the browser. */
export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Reset tokens are short enough to read but still high entropy. */
export function randomCode(length = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let output = '';
  const buffer = crypto.randomBytes(length);
  for (let index = 0; index < length; index += 1) {
    output += alphabet[buffer[index]! % alphabet.length];
  }
  return output;
}

/** Only hashes of session/reset tokens are stored, never the token itself. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
