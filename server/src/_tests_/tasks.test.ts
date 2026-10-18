import { describe, expect, it, beforeEach } from 'vitest';
import supertest from 'supertest';
import { createTestCtx, createTestUser, resetTestData } from './helpers';

describe('Study tasks', () => {
  let ctx: Awaited<ReturnType<typeof createTestCtx>>;

  beforeEach(async () => {
    await resetTestData();
    ctx = await createTestCtx();
  });

  it('creates, reads, updates and deletes the user’s own tasks', async () => {
    const user = await createTestUser(ctx, { email: 'tasks@student.test' });
    const { cookieValue } = await ctx.signIn(user.id);
    const request = supertest(ctx.app);

    const created = await request
      .post('/api/tasks')
      .set('Cookie', cookieValue)
      .send({ title: 'Review lecture notes' })
      .expect(201);

    expect(created.body.data.title).toBe('Review lecture notes');
    expect(created.body.data.userId).toBe(user.id);

    const fetched = await request
      .get('/api/tasks')
      .set('Cookie', cookieValue)
      .query({ search: 'lecture' })
      .expect(200);

    expect(fetched.body.data).toHaveLength(1);
    expect(fetched.body.data[0].title).toBe('Review lecture notes');
    expect(fetched.body.meta.total).toBe(1);

    const patched = await request
      .patch('/api/tasks/' + created.body.data.id)
      .set('Cookie', cookieValue)
      .send({ status: 'done' })
      .expect(200);

    expect(patched.body.data.status).toBe('done');
    expect(patched.body.data.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await request
      .delete('/api/tasks/' + created.body.data.id)
      .set('Cookie', cookieValue)
      .expect(200);

    const missing = await request
      .get('/api/tasks/' + created.body.data.id)
      .set('Cookie', cookieValue)
      .expect(404);

    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('cannot read another user’s task', async () => {
    const userA = await createTestUser(ctx, { email: 'owner@student.test' });
    const userB = await createTestUser(ctx, { email: 'intruder@student.test' });
    const { cookieValue: cookieA } = await ctx.signIn(userA.id);
    const { cookieValue: cookieB } = await ctx.signIn(userB.id);
    const request = supertest(ctx.app);

    const created = await request
      .post('/api/tasks')
      .set('Cookie', cookieA)
      .send({ title: 'Owner task' })
      .expect(201);

    const other = await request
      .get('/api/tasks/' + created.body.data.id)
      .set('Cookie', cookieB)
      .expect(404);

    expect(other.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 401 without a session cookie', async () => {
    const request = supertest(ctx.app);
    const res = await request.get('/api/tasks').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
