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
  seedAcademicFixture,
  seedUser,
} from './helpers/db.helper.js';

const ADMIN_ORIGIN = 'http://localhost:3001';

describe('Academic & Access Policy API (/api/semesters, /api/subjects, /api/classes)', () => {
  let ctx: ApiTestAppContext;

  beforeAll(async () => {
    ctx = await createApiTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('CRUD /api/semesters & /api/subjects -> ADMIN succeeds (201/200), duplicate -> 409, staff/student -> 403', async () => {
    const admin = await seedUser(ctx.dataSource, {
      email: 'admin@school.edu.vn',
      fullName: 'Admin',
      role: Role.ADMIN,
    });
    const lecturer = await seedUser(ctx.dataSource, {
      email: 'lecturer@school.edu.vn',
      fullName: 'Lecturer',
      role: Role.LECTURER,
    });

    const adminToken = (
      await loginAs(ctx.app, {
        username: admin.user.email,
        password: admin.password,
        origin: ADMIN_ORIGIN,
      })
    ).accessToken;
    const lecturerToken = (
      await loginAs(ctx.app, {
        username: lecturer.user.email,
        password: lecturer.password,
      })
    ).accessToken;

    await request(ctx.app.getHttpServer())
      .post('/api/semesters')
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        semesterCode: 'HK261',
        name: 'Fall 2026',
        startDate: '2026-09-01T00:00:00.000Z',
        endDate: '2026-12-31T00:00:00.000Z',
      })
      .expect(403);

    const semRes = await request(ctx.app.getHttpServer())
      .post('/api/semesters')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        semesterCode: 'HK261',
        name: 'Fall 2026',
        startDate: '2026-09-01T00:00:00.000Z',
        endDate: '2026-12-31T00:00:00.000Z',
      })
      .expect(201);
    const semesterId = semRes.body.data.id as string;

    await request(ctx.app.getHttpServer())
      .post('/api/semesters')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        semesterCode: 'HK261',
        name: 'Duplicate',
        startDate: '2026-09-01T00:00:00.000Z',
        endDate: '2026-12-31T00:00:00.000Z',
      })
      .expect(409);

    const updatedSem = await request(ctx.app.getHttpServer())
      .patch(`/api/semesters/${semesterId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Fall 2026 Updated' })
      .expect(200);
    expect(updatedSem.body.data.name).toBe('Fall 2026 Updated');

    const subRes = await request(ctx.app.getHttpServer())
      .post('/api/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectCode: 'SE301',
        name: 'Quality Assurance',
        description: 'Testing & QA',
      })
      .expect(201);
    expect(subRes.body.data.subjectCode).toBe('SE301');

    const listSubs = await request(ctx.app.getHttpServer())
      .get('/api/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listSubs.body.data).toHaveLength(1);

    await request(ctx.app.getHttpServer())
      .delete(`/api/semesters/${semesterId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('POST /api/classes & GET /api/classes/my -> creates class and scopes visibility by role', async () => {
    const fixture = await seedAcademicFixture(ctx.dataSource);
    const adminToken = (
      await loginAs(ctx.app, {
        username: fixture.admin.user.email,
        password: fixture.admin.password,
        origin: ADMIN_ORIGIN,
      })
    ).accessToken;
    const lecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.lecturer.user.email,
        password: fixture.lecturer.password,
      })
    ).accessToken;
    const enrolledToken = (
      await loginAs(ctx.app, {
        username: fixture.enrolledStudent.user.email,
        password: fixture.enrolledStudent.password,
      })
    ).accessToken;
    const outsiderToken = (
      await loginAs(ctx.app, {
        username: fixture.outsiderStudent.user.email,
        password: fixture.outsiderStudent.password,
      })
    ).accessToken;

    const createdClass = await request(ctx.app.getHttpServer())
      .post('/api/classes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        classCode: 'CS101-02',
        name: 'Software Testing - Group 02',
        subjectId: fixture.subject.id,
        semesterId: fixture.semester.id,
        lecturerId: fixture.lecturer.user.id,
      })
      .expect(201);
    expect(createdClass.body.data.classCode).toBe('CS101-02');

    const lecturerClasses = await request(ctx.app.getHttpServer())
      .get('/api/classes/my')
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    expect(lecturerClasses.body.data).toHaveLength(2);

    const enrolledClasses = await request(ctx.app.getHttpServer())
      .get('/api/classes/my')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(enrolledClasses.body.data).toHaveLength(1);
    expect(enrolledClasses.body.data[0].id).toBe(fixture.classroom.id);

    const outsiderClasses = await request(ctx.app.getHttpServer())
      .get('/api/classes/my')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(outsiderClasses.body.data).toEqual([]);
  });

  it('POST/GET/DELETE /api/classes/:classId/participants -> manages enrollment and enforces class ownership', async () => {
    const fixture = await seedAcademicFixture(ctx.dataSource);
    const classId = fixture.classroom.id;

    const lecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.lecturer.user.email,
        password: fixture.lecturer.password,
      })
    ).accessToken;
    const otherLecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.otherLecturer.user.email,
        password: fixture.otherLecturer.password,
      })
    ).accessToken;
    const enrolledToken = (
      await loginAs(ctx.app, {
        username: fixture.enrolledStudent.user.email,
        password: fixture.enrolledStudent.password,
      })
    ).accessToken;

    // Student & non-owner lecturer are forbidden from managing participants
    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({ studentId: fixture.outsiderStudent.user.id })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${otherLecturerToken}`)
      .send({ studentId: fixture.outsiderStudent.user.id })
      .expect(403);

    // Owner lecturer adds outsiderStudent -> 201
    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ studentId: fixture.outsiderStudent.user.id })
      .expect(201);

    // Duplicate add -> 409
    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ studentId: fixture.outsiderStudent.user.id })
      .expect(409);

    const listRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    expect(listRes.body.data).toHaveLength(2);

    // Remove outsiderStudent -> 200
    await request(ctx.app.getHttpServer())
      .delete(`/api/classes/${classId}/participants/${fixture.outsiderStudent.user.id}`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);

    const afterRemove = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/participants`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    expect(afterRemove.body.data).toHaveLength(1);
  });

  it('enforces class access policy on /classmates (enrolled student OK, outsider 403) and /students roster (staff only)', async () => {
    const fixture = await seedAcademicFixture(ctx.dataSource);
    const classId = fixture.classroom.id;

    const lecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.lecturer.user.email,
        password: fixture.lecturer.password,
      })
    ).accessToken;
    const enrolledToken = (
      await loginAs(ctx.app, {
        username: fixture.enrolledStudent.user.email,
        password: fixture.enrolledStudent.password,
      })
    ).accessToken;
    const outsiderToken = (
      await loginAs(ctx.app, {
        username: fixture.outsiderStudent.user.email,
        password: fixture.outsiderStudent.password,
      })
    ).accessToken;

    const classmatesRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/classmates`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(classmatesRes.body.data).toHaveLength(1);

    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/classmates`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/students`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(403);

    const rosterRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/students`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    expect(rosterRes.body.data).toHaveLength(1);
  });
});
