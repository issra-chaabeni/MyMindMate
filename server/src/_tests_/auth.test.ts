import { describe, expect, it, beforeEach } from 'vitest';
import supertest from 'supertest';
import { createTestCtx, createTestUser, resetTestData } from './helpers';

function request(ctx: Awaited<ReturnType<typeof createTestCtx>>) {
  return supertest(ctx.app);
}

describe('POST /api/auth/register', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('creates a user and signs them in immediately', async () => {
    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'New Student',
        email: 'new@student.test',
        password: 'StudyRoom123',
        confirmPassword: 'StudyRoom123',
        acceptedTerms: true,
      })
      .expect(201);

    expect(res.body.data.user).toMatchObject({
      name: 'New Student',
      email: 'new@student.test',
      emailVerified: false,
      onboardingCompleted: false,
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects duplicate emails', async () => {
    const email = 'duplicate@student.test';

    await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'First',
        email,
        password: 'StudyRoom123',
        confirmPassword: 'StudyRoom123',
        acceptedTerms: true,
      })
      .expect(201);

    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'Second',
        email,
        password: 'StudyRoom456',
        confirmPassword: 'StudyRoom456',
        acceptedTerms: true,
      })
      .expect(409);

    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.body.error.details?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email', message: 'That email is already registered.' }),
      ]),
    );
  });

  it('rejects mismatched passwords', async () => {
    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'Mismatch',
        email: 'mismatch@student.test',
        password: 'StudyRoom123',
        confirmPassword: 'DifferentOne',
        acceptedTerms: true,
      })
      .expect(422);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'confirmPassword',
          message: expect.stringContaining('match'),
        }),
      ]),
    );
  });

  it('rejects a password that is too short', async () => {
    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'Short',
        email: 'short@student.test',
        password: 'Sh1',
        confirmPassword: 'Sh1',
        acceptedTerms: true,
      })
      .expect(422);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'password',
          message: expect.stringContaining('letter'),
        }),
      ]),
    );
  });

  it('rejects an unaccepted privacy policy', async () => {
    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'NoTerms',
        email: 'noterms@student.test',
        password: 'StudyRoom123',
        confirmPassword: 'StudyRoom123',
        acceptedTerms: false,
      })
      .expect(422);

    expect(res.body.error.details?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'acceptedTerms', message: 'Please accept the privacy policy and terms to continue.' }),
      ]),
    );
  });

  it('normalises emails to lowercase', async () => {
    const res = await request(ctx)
      .post('/api/auth/register')
      .send({
        name: 'Case',
        email: 'MixedCase@Student.Test',
        password: 'StudyRoom123',
        confirmPassword: 'StudyRoom123',
        acceptedTerms: true,
      })
      .expect(201);

    expect(res.body.data.user.email).toBe('mixedcase@student.test');
  });
});

describe('POST /api/auth/login', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('returns a session and a Set-Cookie header for valid credentials', async () => {
    const user = await createTestUser(ctx, { email: 'login@student.test' });

    const res = await request(ctx)
      .post('/api/auth/login')
      .send({
        email: user.email,
        password: 'TestPassword123',
        rememberMe: true,
      })
      .expect(200);

    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.body.data.user).toMatchObject({ email: user.email, name: 'Test User' });
  });

  it('returns a generic error for a wrong password', async () => {
    const user = await createTestUser(ctx, { email: 'wrong-pass@student.test' });

    const res = await request(ctx)
      .post('/api/auth/login')
      .send({
        email: user.email,
        password: 'WrongPassword123',
      })
      .expect(401);

    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.error.message).toBe('Email or password is not correct.');
  });

  it('returns a generic error for an unknown email', async () => {
    const res = await request(ctx)
      .post('/api/auth/login')
      .send({
        email: 'nonexistent@student.test',
        password: 'StudyRoom123',
      })
      .expect(401);

    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.error.message).toBe('Email or password is not correct.');
  });

  it('rejects a disabled account', async () => {
    const user = await createTestUser(ctx, { email: 'disabled@student.test' });
    await ctx.prisma.user.update({ where: { id: user.id }, data: { status: 'disabled' } });

    const res = await request(ctx)
      .post('/api/auth/login')
      .send({
        email: user.email,
        password: 'TestPassword123',
      })
      .expect(403);

    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('POST /api/auth/logout', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('clears the session cookie and responds signedOut', async () => {
    const user = await createTestUser(ctx);
    const { cookieValue } = await ctx.signIn(user.id);

    const res = await request(ctx)
      .post('/api/auth/logout')
      .set('Cookie', cookieValue)
      .expect(200);

    expect(res.body.data.signedOut).toBe(true);
    expect(res.headers['set-cookie']).toBeDefined();
  });
});

describe('GET /api/auth/me', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('returns the signed-in user', async () => {
    const user = await createTestUser(ctx, { email: 'me@student.test' });
    const { cookieValue } = await ctx.signIn(user.id);

    const res = await request(ctx)
      .get('/api/auth/me')
      .set('Cookie', cookieValue)
      .expect(200);

    expect(res.body.data.user.email).toBe(user.email);
  });

  it('returns 401 without credentials', async () => {
    const res = await request(ctx).get('/api/auth/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('POST /api/auth/onboarding', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('updates the profile and marks onboarding complete', async () => {
    const user = await createTestUser(ctx, { email: 'onboarding@student.test' });
    const { cookieValue } = await ctx.signIn(user.id);

    const res = await request(ctx)
      .post('/api/auth/onboarding')
      .set('Cookie', cookieValue)
      .send({
        displayName: 'Renamed Student',
        educationLevel: 'university',
        subjects: ['Biology', 'Statistics'],
      })
      .expect(200);

    expect(res.body.data.user.name).toBe('Renamed Student');
    expect(res.body.data.user.educationLevel).toBe('university');
    expect(res.body.data.user.subjects).toEqual(['Biology', 'Statistics']);
    expect(res.body.data.user.onboardingCompleted).toBe(true);
  });

  it('returns 401 without credentials', async () => {
    const res = await request(ctx)
      .post('/api/auth/onboarding')
      .send({ displayName: 'No Auth' })
      .expect(401);

    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
