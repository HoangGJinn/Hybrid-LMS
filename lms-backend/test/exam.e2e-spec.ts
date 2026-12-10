import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ItemType } from '../src/modules/content/enums/item-type.enum.js';
import { ExamFormat } from '../src/modules/exam/enums/exam-format.enum.js';
import { ExamSessionStatus } from '../src/modules/exam/enums/exam-session-status.enum.js';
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

const sampleQuestions = [
  {
    content: 'HTTP 401 indicates what condition?',
    options: [
      { content: 'Unauthenticated / missing credentials', isCorrect: true },
      { content: 'Resource deleted permanently', isCorrect: false },
    ],
  },
  {
    content: 'Which testing layer verifies HTTP endpoints against a test DB?',
    options: [
      { content: 'API Test', isCorrect: true },
      { content: 'Static linter', isCorrect: false },
    ],
  },
];

describe('Exam & Auto-Grading API (/api/classes/:classId/exams & /api/exam-sessions)', () => {
  let ctx: ApiTestAppContext;
  let fixture: AcademicFixture;
  let lecturerToken: string;
  let otherLecturerToken: string;
  let enrolledToken: string;
  let outsiderToken: string;
  let sectionId: string;

  const openExamWindow = () => {
    const now = Date.now();
    return {
      startTime: new Date(now - 5 * 60 * 1000).toISOString(),
      endTime: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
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
      .send({ title: 'Week 2 - Exams' })
      .expect(201);
    sectionId = sectionRes.body.data.id as string;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('POST /api/classes/:classId/exams -> enforces lecturer ownership (403) and schedule validation (400)', async () => {
    const { startTime, endTime } = openExamWindow();
    const classId = fixture.classroom.id;

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({
        examName: 'Unauthorized Exam',
        startTime,
        endTime,
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: sampleQuestions,
      })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams`)
      .set('Authorization', `Bearer ${otherLecturerToken}`)
      .send({
        examName: 'Other Lecturer Exam',
        startTime,
        endTime,
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: sampleQuestions,
      })
      .expect(403);

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        examName: 'Invalid Duration Exam',
        startTime,
        endTime,
        durationMinutes: 0,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: sampleQuestions,
      })
      .expect(400);

    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        examName: 'Invalid Window Exam',
        startTime: endTime,
        endTime: startTime,
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: sampleQuestions,
      })
      .expect(400);
  });

  it('completes full MCQ exam lifecycle: create -> publish -> start session -> autosave -> submit -> review -> lecturer results', async () => {
    const { startTime, endTime } = openExamWindow();
    const classId = fixture.classroom.id;

    // 1. Lecturer creates MCQ exam
    const createdExam = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        examName: 'Midterm QA Quiz',
        startTime,
        endTime,
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        showResults: true,
        shuffleQuestions: false,
        shuffleOptions: false,
        questions: sampleQuestions,
      })
      .expect(201);

    const examId = createdExam.body.data.id as string;
    const lecturerQuestions = createdExam.body.data.questions as Array<{
      id: string;
      options: Array<{ id: string; isCorrect: boolean }>;
    }>;
    expect(lecturerQuestions).toHaveLength(2);

    // 2. Lecturer places exam into section and publishes it (isVisible: true) so students can view it
    const examItemId = randomUUID();
    await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/sections/${sectionId}/items`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({
        id: examItemId,
        itemType: ItemType.EXAM,
        title: 'Midterm QA Quiz',
        examId,
      })
      .expect(201);

    await request(ctx.app.getHttpServer())
      .patch(`/api/classes/${classId}/sections/${sectionId}/items/${examItemId}`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ isVisible: true })
      .expect(200);

    // 3. Enrolled student lists exams & enters lobby; outsider student is forbidden (403)
    const myExams = await request(ctx.app.getHttpServer())
      .get('/api/exams/me')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(myExams.body.data).toHaveLength(1);
    expect(myExams.body.data[0].id).toBe(examId);

    const lobbyRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/exams/${examId}/student`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(lobbyRes.body.data).toMatchObject({
      id: examId,
      questionCount: 2,
      canStartNewAttempt: true,
    });

    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/exams/${examId}/student`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    // 4. Enrolled student starts attempt — answer keys MUST NOT leak in options
    const sessionRes = await request(ctx.app.getHttpServer())
      .post(`/api/classes/${classId}/exams/${examId}/sessions`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(201);

    const sessionId = sessionRes.body.data.session.id as string;
    const studentQuestions = sessionRes.body.data.questions as Array<{
      id: string;
      options: Array<Record<string, unknown>>;
    }>;
    expect(studentQuestions).toHaveLength(2);
    for (const q of studentQuestions) {
      for (const opt of q.options) {
        expect(opt).not.toHaveProperty('isCorrect');
      }
    }

    // Build correct answers from lecturer view
    const correctOptionByQuestion = new Map<string, string>();
    for (const q of lecturerQuestions) {
      const correct = q.options.find((o) => o.isCorrect);
      if (correct) correctOptionByQuestion.set(q.id, correct.id);
    }

    // 5. Outsider student cannot access or mutate someone else's session -> 404
    await request(ctx.app.getHttpServer())
      .put(`/api/exam-sessions/${sessionId}/answers`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({
        answers: [
          {
            questionId: lecturerQuestions[0].id,
            optionId: correctOptionByQuestion.get(lecturerQuestions[0].id),
          },
        ],
      })
      .expect(404);

    // 6. Auto-save answer for question 1
    const saveRes = await request(ctx.app.getHttpServer())
      .put(`/api/exam-sessions/${sessionId}/answers`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({
        answers: [
          {
            questionId: lecturerQuestions[0].id,
            optionId: correctOptionByQuestion.get(lecturerQuestions[0].id),
          },
        ],
      })
      .expect(200);
    expect(saveRes.body.data.savedQuestionIds).toEqual([
      lecturerQuestions[0].id,
    ]);

    // 7. Submit with remaining answer for question 2 -> auto-graded 10/10
    const submitRes = await request(ctx.app.getHttpServer())
      .post(`/api/exam-sessions/${sessionId}/submit`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({
        answers: [
          {
            questionId: lecturerQuestions[1].id,
            optionId: correctOptionByQuestion.get(lecturerQuestions[1].id),
          },
        ],
      })
      .expect(201);

    expect(submitRes.body.data).toMatchObject({
      sessionId,
      examId,
      status: ExamSessionStatus.COMPLETED,
      score: 10,
      correctCount: 2,
      totalQuestions: 2,
    });

    // 8. Student reviews completed attempt
    const reviewRes = await request(ctx.app.getHttpServer())
      .get(`/api/exam-sessions/${sessionId}/review`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(reviewRes.body.data.score).toBe(10);
    expect(reviewRes.body.data.correctCount).toBe(2);

    // 9. Lecturer views class results; student is forbidden (403)
    await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/exams/${examId}/results`)
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(403);

    const resultsRes = await request(ctx.app.getHttpServer())
      .get(`/api/classes/${classId}/exams/${examId}/results`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .expect(200);

    expect(resultsRes.body.data.summary).toMatchObject({
      totalStudents: 1,
      startedCount: 1,
      submittedCount: 1,
      gradedCount: 1,
      averageScore: 10,
    });
    expect(resultsRes.body.data.students[0].bestScore).toBe(10);
  });
});
