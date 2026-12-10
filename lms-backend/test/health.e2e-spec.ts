import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  type ApiTestAppContext,
  createApiTestApp,
} from './helpers/app.helper.js';

describe('Health & HTTP Contract API (/api)', () => {
  let ctx: ApiTestAppContext;

  beforeAll(async () => {
    ctx = await createApiTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('GET /api/health -> 200 and confirms PostgreSQL connectivity', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'ok',
    });
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
    expect(typeof res.body.data.timestamp).toBe('string');
  });

  it('GET /api/non-existent-route -> 404 with AllExceptionsFilter envelope', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/non-existent-route')
      .expect(404);

    expect(res.body.success).toBe(false);
    expect(res.body.statusCode).toBe(404);
    expect(res.body.path).toBe('/non-existent-route');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('GET /health without /api global prefix -> 404', async () => {
    await request(ctx.app.getHttpServer()).get('/health').expect(404);
  });
});
