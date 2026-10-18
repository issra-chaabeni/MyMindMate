import { describe, expect, it, beforeEach } from 'vitest';
import supertest from 'supertest';
import { createTestCtx, createTestUser, resetTestData } from './helpers';

describe('Mood check-ins', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('creates, lists and deletes only the user’s own moods', async () => {
    const user = await createTestUser(ctx, { email: 'mood@student.test' });
    const { cookieValue } = await ctx.signIn(user.id);
    const request = supertest(ctx.app);

    const created = await request
      .post('/api/moods')
      .set('Cookie', cookieValue)
      .send({ mood: 'focused', note: 'deep work block', helpfulActivity: 'start a short study session' })
      .expect(201);

    expect(created.body.data.entry.mood).toBe('focused');
    expect(created.body.data.entry.userId).toBe(user.id);
    expect(created.body.data.suggestions).toBeInstanceOf(Array);
    expect(created.body.data.disclaimer).toContain('not medical advice');

    const listed = await request
      .get('/api/moods')
      .set('Cookie', cookieValue)
      .expect(200);

    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].mood).toBe('focused');
    expect(listed.body.meta.catalogue).toBeInstanceOf(Array);

    await request
      .delete('/api/moods/' + created.body.data.entry.id)
      .set('Cookie', cookieValue)
      .expect(200);

    const afterDelete = await request
      .get('/api/moods')
      .set('Cookie', cookieValue)
      .expect(200);

    expect(afterDelete.body.data).toHaveLength(0);
  });

  it('returns 401 without a session cookie', async () => {
    const request = supertest(ctx.app);
    const res = await request.get('/api/moods').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an unknown mood', async () => {
    const user = await createTestUser(ctx, { email: 'unknown-mood@student.test' });
    const { cookieValue } = await ctx.signIn(user.id);
    const request = supertest(ctx.app);

    const res = await request
      .post('/api/moods')
      .set('Cookie', cookieValue)
      .send({ mood: 'ecstatic' })
      .expect(422);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
