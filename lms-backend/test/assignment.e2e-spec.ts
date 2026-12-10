import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { SubmissionType } from '../src/modules/assignment/enums/submission-type.enum.js';
import {
  type ApiTestAppContext,
  createApiTestApp,
} from './helpers/app.helper.js';
import {
  type AcademicFixture,
  loginAs,
  resetDatabase,
  seedAcademicFixture,
} from './helpers/db.helper.js';

describe('Assignment & Grading API (/api/classes/:classId/assignments)', () => {
  let ctx: ApiTestAppContext;
  let fixture: AcademicFixture;
  let lecturerToken: string;
  let otherLecturerToken: string;
  let enrolledToken: string;
  let outsiderToken: string;
  let sectionId: string;

  const openWindow = () => {
    const now = Date.now();
    return {
      openAt: new Date(now - 60 * 60 * 1000).toISOString(),
      endAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    };
  };

  beforeAll(async () => {
    ctx = await createApiTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);
    fixture = await seedAcademicFixture(ctx.dataSource);

    lecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.lecturer.user.email,
        password: fixture.lecturer.password,
      })
    ).accessToken;
    otherLecturerToken = (
      await loginAs(ctx.app, {
        username: fixture.otherLecturer.user.email,
        password: fixture.otherLecturer.password,
      })
    ).accessToken;
    enrolledToken = (
      await loginAs(ctx.app, {
        username: fixture.enrolledStudent.user.email,
        password: fixture.enrolledStudent.password,
      })
    ).accessToken;
    outsiderToken = (
      await loginAs(ctx.app, {
        username: fixture.outsiderStudent.user.email,
        password: fixture.outsiderStudent.password,
      })
    ).accessToken;

    const sectionRes = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${fixture.classroom.id}/sections`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ title: 'Week 1 - Assignments' })
      .expect(201);
    sectionId = sectionRes.body.data.id as string;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('POST /api/classes/:classId/assignments -> 201 for class lecturer, 403 for student/other lecturer, 400 on invalid schedule', async () => {
    const { openAt, endAt } = openWindow();

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${fixture.classroom.id}/assignments`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({
        title: 'Blocked Student Create',
        instruction: 'Should fail',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${fixture.classroom.id}/assignments`)
      .set('Authorization', `Bearer ${otherLecturerToken}`)
      .send({
        title: 'Blocked Other Lecturer',
        instruction: 'Should fail',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(403);

    // Invalid schedule: endAt <= openAt -> 400
    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${fixture.classroom.id}/assignments`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        title: 'Invalid Schedule',
        instruction: 'End before open',
        openAt: endAt,
        endAt: openAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(400);

    const created = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${fixture.classroom.id}/assignments`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        title: 'Lab 01: API Testing',
        instruction: 'Write test cases for Auth API',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(201);

    expect(created.body.data).toMatchObject({
      classId: fixture.classroom.id,
      title: 'Lab 01: API Testing',
      submissionType: SubmissionType.TEXT,
    });
  });

  it('completes full student submission -> resubmission -> lecturer grading -> student view flow', async () => {
    const { openAt, endAt } = openWindow();
    const classId = fixture.classroom.id;

    const created = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/assignments`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        title: 'Lab 02: Blackbox Plan',
        instruction: 'Submit your test plan online',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(201);
    const assignmentId = created.body.data.id as string;

    // Newly placed section item starts hidden -> enrolled student cannot see it yet (404)
    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(404);

    // Lecturer finds the section item and publishes it (isVisible: true)
    const sectionsRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/sections`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    const sections = sectionsRes.body.data as Array<{
      id: string;
      items: Array<{ id: string; assignmentId: string | null }>;
    }>;
    const itemId = sections
      .flatMap((s) => s.items)
      .find((item) => item.assignmentId === assignmentId)?.id;
    expect(itemId).toBeTruthy();

    await request(ctx.app.getHttpServer())
      .patch(`/api/classes/${classId}/sections/${sectionId}/items/${itemId}`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ isVisible: true })
      .expect(200);

    // Enrolled student sees it; outsider student gets 403
    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);

    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    const myAssignments = await request(ctx.app.getHttpServer())
      .get('/api/assignments/me')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(myAssignments.body.data).toHaveLength(1);

    // Outsider student & lecturer cannot submit
    await request(ctx.app.getHttpServer())
      .put(`/api/classes/${classId}/assignments/${assignmentId}/submission`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ fileIds: [], answerText: 'Unauthorized' })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .put(`/api/classes/${classId}/assignments/${assignmentId}/submission`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ fileIds: [], answerText: 'Lecturer cannot submit' })
      .expect(403);

    // Initial submission
    const sub1 = await request(ctx.app.getHttpServer())
      .put(`/api/classes/${classId}/assignments/${assignmentId}/submission`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({ fileIds: [], answerText: 'Draft answer' })
      .expect(200);
    expect(sub1.body.data.answerText).toBe('Draft answer');

    // Resubmission updates existing row (unique constraint upsert)
    const sub2 = await request(ctx.app.getHttpServer())
      .put(`/api/classes/${classId}/assignments/${assignmentId}/submission`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({ fileIds: [], answerText: 'Final polished answer' })
      .expect(200);
    expect(sub2.body.data.id).toBe(sub1.body.data.id);
    expect(sub2.body.data.answerText).toBe('Final polished answer');

    // Lecturer lists submissions -> 1 item
    const submissionsRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/assignments/${assignmentId}/submissions`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);
    expect(submissionsRes.body.data).toHaveLength(1);
    const submissionId = submissionsRes.body.data[0].id as string;

    // Student cannot grade (403); invalid score > 10 -> 400
    await request(ctx.app.getHttpServer())
      .put(
        `/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
      )
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({ score: 10 })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .put(
        `/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
      )
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ score: 11 })
      .expect(400);

    // Lecturer grades submission -> 200
    const graded = await request(ctx.app.getHttpServer())
      .put(
        `/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
      )
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ score: 8.5, comment: 'Well structured' })
      .expect(200);
    expect(graded.body.data.score).toBe(8.5);
    expect(graded.body.data.comment).toBe('Well structured');

    // Student views their graded submissions
    const mySubmissions = await request(ctx.app.getHttpServer())
      .get('/api/submissions/me')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(mySubmissions.body.data).toHaveLength(1);
    expect(mySubmissions.body.data[0].score).toBe(8.5);

    // Deleting an assignment that already has submissions is blocked -> 409 Conflict
    await request(ctx.app.getHttpServer())
      .delete(`/api/classes/${classId}/assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(409);
  });

  it('DELETE /api/classes/:classId/assignments/:assignmentId -> 204 when no submissions exist', async () => {
    const { openAt, endAt } = openWindow();
    const classId = fixture.classroom.id;

    const created = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/assignments`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        title: 'Removable Assignment',
        instruction: 'No submissions yet',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      })
      .expect(201);

    await request(ctx.app.getHttpServer())
      .delete(`/api/classes/${classId}/assignments/${created.body.data.id}`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(204);
  });
});
