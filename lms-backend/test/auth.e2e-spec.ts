import { UnauthorizedException } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Role } from '../src/common/enums/role.enum.js';
import {
  type ApiTestAppContext,
  createApiTestApp,
} from './helpers/app.helper.js';
import {
  extractCookies,
  loginAs,
  resetDatabase,
  seedUser,
} from './helpers/db.helper.js';

const getSetCookieList = (header: string | string[] | undefined): string[] => {
  if (!header) return [];
  return Array.isArray(header) ? header : [header];
};

describe('Auth API (/api/auth)', () => {
  let ctx: ApiTestAppContext;

  beforeAll(async () => {
    ctx = await createApiTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);
    ctx.mockGoogleAuth.verifyToken.mockReset();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('POST /api/auth/login -> 200 with accessToken and httpOnly refresh_token cookie (by email)', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student01@school.edu.vn',
      fullName: 'Student 01',
      role: Role.STUDENT,
      code: 'SV26000001',
      password: 'Password123!',
    });

    const res = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'student01@school.edu.vn', password: 'Password123!' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.statusCode).toBe(200);
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(res.body.data.user).toMatchObject({
      email: 'student01@school.edu.vn',
      role: Role.STUDENT,
      code: 'SV26000001',
    });

    const cookies = getSetCookieList(res.headers['set-cookie']);
    expect(
      cookies.some(
        (c) =>
          c.includes('refresh_token=') &&
          c.includes('HttpOnly') &&
          c.includes('Path=/api/auth'),
      ),
    ).toBe(true);
  });

  it('POST /api/auth/login -> 200 when signing in with studentCode', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student02@school.edu.vn',
      fullName: 'Student 02',
      role: Role.STUDENT,
      code: 'SV26000002',
      password: 'Password123!',
    });

    const res = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'SV26000002', password: 'Password123!' })
      .expect(200);

    expect(res.body.data.user.code).toBe('SV26000002');
  });

  it('POST /api/auth/login -> 401 on wrong password or unknown account', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student01@school.edu.vn',
      fullName: 'Student 01',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const wrongPass = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'student01@school.edu.vn', password: 'WrongPass!' })
      .expect(401);
    expect(wrongPass.body.success).toBe(false);

    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'missing@school.edu.vn', password: 'Password123!' })
      .expect(401);
  });

  it('POST /api/auth/login -> 401 when account is disabled (isActive=false)', async () => {
    await seedUser(ctx.dataSource, {
      email: 'disabled@school.edu.vn',
      fullName: 'Disabled User',
      role: Role.STUDENT,
      password: 'Password123!',
      isActive: false,
    });

    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'disabled@school.edu.vn', password: 'Password123!' })
      .expect(401);
  });

  it('POST /api/auth/login -> 400 when payload fails ValidationPipe (short password or extra field)', async () => {
    const shortRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'student01@school.edu.vn', password: '123' })
      .expect(400);
    expect(shortRes.body.success).toBe(false);

    const extraFieldRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({
        username: 'student01@school.edu.vn',
        password: 'Password123!',
        unexpectedField: true,
      })
      .expect(400);
    expect(extraFieldRes.body.success).toBe(false);
  });

  it('enforces portal role isolation between learning portal and admin portal', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student01@school.edu.vn',
      fullName: 'Student 01',
      role: Role.STUDENT,
      password: 'Password123!',
    });
    await seedUser(ctx.dataSource, {
      email: 'admin@school.edu.vn',
      fullName: 'Admin User',
      role: Role.ADMIN,
      password: 'Password123!',
    });

    // Student cannot log in from Admin origin
    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3001')
      .send({ username: 'student01@school.edu.vn', password: 'Password123!' })
      .expect(403);

    // Admin cannot log in from learning portal
    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3000')
      .send({ username: 'admin@school.edu.vn', password: 'Password123!' })
      .expect(403);

    // Admin logs in from Admin origin -> 200 with admin_refresh_token cookie
    const adminRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3001')
      .send({ username: 'admin@school.edu.vn', password: 'Password123!' })
      .expect(200);

    const cookies = getSetCookieList(adminRes.headers['set-cookie']);
    expect(cookies.some((c) => c.includes('admin_refresh_token='))).toBe(true);
  });

  it('POST /api/auth/google -> 200 creates new STUDENT + profile in DB; 401 on invalid token', async () => {
    ctx.mockGoogleAuth.verifyToken.mockResolvedValueOnce({
      googleId: 'google-sub-1001',
      email: 'newgoogle@school.edu.vn',
      fullName: 'New Google Student',
      avatarUrl: null,
    });

    const okRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/google')
      .send({ idToken: 'valid-google-id-token' })
      .expect(200);

    expect(okRes.body.data.user).toMatchObject({
      email: 'newgoogle@school.edu.vn',
      role: Role.STUDENT,
    });
    expect(okRes.body.data.user.code).toMatch(/^SV\d{8}$/);

    ctx.mockGoogleAuth.verifyToken.mockRejectedValueOnce(
      new UnauthorizedException('Invalid Google token'),
    );

    await request(ctx.app.getHttpServer())
      .post('/api/auth/google')
      .send({ idToken: 'bad-token' })
      .expect(401);
  });

  it('GET /api/auth/me -> 200 with valid Bearer JWT, 401 without or invalid JWT', async () => {
    await seedUser(ctx.dataSource, {
      email: 'lecturer01@school.edu.vn',
      fullName: 'Lecturer 01',
      role: Role.LECTURER,
      code: 'GV26000001',
      password: 'Password123!',
    });

    await request(ctx.app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(ctx.app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);

    const session = await loginAs(ctx.app, {
      username: 'lecturer01@school.edu.vn',
      password: 'Password123!',
    });

    const meRes = await request(ctx.app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);

    expect(meRes.body.data).toMatchObject({
      email: 'lecturer01@school.edu.vn',
      role: Role.LECTURER,
      code: 'GV26000001',
    });
  });

  it('POST /api/auth/refresh -> 200 rotates token and rejects reuse of old token (401)', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student01@school.edu.vn',
      fullName: 'Student 01',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    await request(ctx.app.getHttpServer()).post('/api/auth/refresh').expect(401);

    const session = await loginAs(ctx.app, {
      username: 'student01@school.edu.vn',
      password: 'Password123!',
    });

    const refreshRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', session.cookies)
      .expect(200);

    expect(typeof refreshRes.body.data.accessToken).toBe('string');
    const rotatedCookies = extractCookies(refreshRes.headers['set-cookie']);
    expect(rotatedCookies).toContain('refresh_token=');
    expect(rotatedCookies).not.toBe(session.cookies);

    // Reusing the already-rotated cookie triggers reuse detection -> 401
    await request(ctx.app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', session.cookies)
      .expect(401);
  });

  it('POST /api/auth/logout -> 200 revokes token family so subsequent refresh fails (401)', async () => {
    await seedUser(ctx.dataSource, {
      email: 'student01@school.edu.vn',
      fullName: 'Student 01',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const session = await loginAs(ctx.app, {
      username: 'student01@school.edu.vn',
      password: 'Password123!',
    });

    const logoutRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', session.cookies)
      .expect(200);

    expect(logoutRes.body.data).toEqual({ message: 'Logged out successfully' });

    await request(ctx.app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', session.cookies)
      .expect(401);
  });
});
