import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Role } from '../src/common/enums/role.enum.js';
import {
  type ApiTestAppContext,
  createApiTestApp,
} from './helpers/app.helper.js';
import {
  loginAs,
  resetDatabase,
  seedUser,
} from './helpers/db.helper.js';

const ADMIN_ORIGIN = 'http://localhost:3001';

describe('User Management API (/api/users)', () => {
  let ctx: ApiTestAppContext;
  let adminToken: string;
  let lecturerToken: string;
  let studentToken: string;

  beforeAll(async () => {
    ctx = await createApiTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);

    const admin = await seedUser(ctx.dataSource, {
      email: 'admin@school.edu.vn',
      fullName: 'System Admin',
      role: Role.ADMIN,
    });
    const lecturer = await seedUser(ctx.dataSource, {
      email: 'lecturer@school.edu.vn',
      fullName: 'Lecturer One',
      role: Role.LECTURER,
    });
    const student = await seedUser(ctx.dataSource, {
      email: 'student@school.edu.vn',
      fullName: 'Student One',
      role: Role.STUDENT,
    });

    adminToken = (
      await loginAs(ctx.app, {
        username: admin.user.email,
        password: admin.password,
        origin: ADMIN_ORIGIN,
      })
    ).accessToken;
    lecturerToken = (
      await loginAs(ctx.app, {
        username: lecturer.user.email,
        password: lecturer.password,
      })
    ).accessToken;
    studentToken = (
      await loginAs(ctx.app, {
        username: student.user.email,
        password: student.password,
      })
    ).accessToken;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('enforces auth & ADMIN-only RBAC on /api/users', async () => {
    await request(ctx.app.getHttpServer()).get('/api/users').expect(401);

    await request(ctx.app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ email: 'newlecturer@school.edu.vn', role: Role.LECTURER })
      .expect(403);
  });

  it('POST /api/users -> 201 creates lecturer & student with auto-generated sequence codes', async () => {
    const lecRes = await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'gv.auto@school.edu.vn',
        fullName: 'Auto Lecturer',
        role: Role.LECTURER,
      })
      .expect(201);

    expect(lecRes.body.data).toMatchObject({
      email: 'gv.auto@school.edu.vn',
      fullName: 'Auto Lecturer',
      role: Role.LECTURER,
      isActive: true,
    });
    expect(lecRes.body.data.code).toMatch(/^GV\d{8}$/);

    const stuRes = await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'sv.auto@school.edu.vn',
        fullName: 'Auto Student',
        role: Role.STUDENT,
      })
      .expect(201);

    expect(stuRes.body.data.code).toMatch(/^SV\d{8}$/);
  });

  it('POST /api/users -> 409 on duplicate email and 400 on invalid DTO values', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'lecturer@school.edu.vn', role: Role.LECTURER })
      .expect(409);

    await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'not-an-email', role: Role.LECTURER })
      .expect(400);

    await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'badrole@school.edu.vn', role: Role.ADMIN })
      .expect(400);

    await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'badcode@school.edu.vn',
        role: Role.STUDENT,
        code: 'INVALID',
      })
      .expect(400);
  });

  it('GET /api/users -> 200 supports pagination and role/search filters', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/users?role=STUDENT&search=Student&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toMatchObject({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].email).toBe('student@school.edu.vn');
  });

  it('GET /api/users/:id -> 400 on invalid UUID, 404 on unknown UUID, 200 on valid user', async () => {
    await request(ctx.app.getHttpServer())
      .get('/api/users/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    await request(ctx.app.getHttpServer())
      .get('/api/users/00000000-0000-4000-8000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    const created = await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'lookup@school.edu.vn', role: Role.LECTURER })
      .expect(201);

    const fetched = await request(ctx.app.getHttpServer())
      .get(`/api/users/${created.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(fetched.body.data.email).toBe('lookup@school.edu.vn');
  });

  it('PATCH/DELETE /api/users/:id lifecycle: update, deactivate, activate, and soft delete', async () => {
    const created = await request(ctx.app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'lifecycle@school.edu.vn', role: Role.STUDENT })
      .expect(201);

    const userId = created.body.data.id as string;

    const updated = await request(ctx.app.getHttpServer())
      .patch(`/api/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Updated Lifecycle Name' })
      .expect(200);
    expect(updated.body.data.fullName).toBe('Updated Lifecycle Name');

    const deactivated = await request(ctx.app.getHttpServer())
      .patch(`/api/users/${userId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(deactivated.body.data.isActive).toBe(false);

    const activated = await request(ctx.app.getHttpServer())
      .patch(`/api/users/${userId}/activate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(activated.body.data.isActive).toBe(true);

    const removed = await request(ctx.app.getHttpServer())
      .delete(`/api/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(removed.body.data.isActive).toBe(false);
    expect(removed.body.data.deletedAt).toBeTruthy();
  });
});
