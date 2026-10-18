import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id with the OWASP recommended baseline (19 MiB, 2 iterations, 1 lane).
 * The raw password is never stored, logged or returned by the API.
 */
const HASH_OPTIONS = Object.freeze({
  algorithm: 2, // Algorithm.Argon2id
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
});

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '123456789',
  '1234567890',
  'qwertyuiop',
  'iloveyou',
  'letmein123',
  'welcome123',
  'mindmateai',
  'adminadmin',
]);

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, HASH_OPTIONS);
}

export async function verifyPassword(digest: string, plain: string): Promise<boolean> {
  try {
    return await verify(digest, plain, HASH_OPTIONS);
  } catch {
    // A malformed hash must never authenticate anyone.
    return false;
  }
}

export interface PasswordProblem {
  field: string;
  message: string;
}

/** Server-side password policy - mirrored (but not trusted) in the client. */
export function checkPasswordStrength(plain: string): PasswordProblem[] {
  const problems: PasswordProblem[] = [];
  if (plain.length < PASSWORD_MIN_LENGTH) {
    problems.push({ field: 'password', message: `Use at least ${PASSWORD_MIN_LENGTH} characters.` });
  }
  if (plain.length > PASSWORD_MAX_LENGTH) {
    problems.push({ field: 'password', message: `Use ${PASSWORD_MAX_LENGTH} characters or fewer.` });
  }
  if (!/[a-zA-Z]/.test(plain)) {
    problems.push({ field: 'password', message: 'Include at least one letter.' });
  }
  if (!/[0-9]/.test(plain)) {
    problems.push({ field: 'password', message: 'Include at least one number.' });
  }
  if (COMMON_PASSWORDS.has(plain.toLowerCase())) {
    problems.push({ field: 'password', message: 'That password is too common. Please choose another.' });
  }
  return problems;
}
