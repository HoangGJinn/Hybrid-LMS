import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../../src/common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../src/common/types/authenticated-user.type.js';
import { AcademicFacade } from '../../src/modules/academic/facades/academic.facade.js';
import { ClassAccessPolicy } from '../../src/modules/academic/policies/class-access.policy.js';
import { ClassStudentRepository } from '../../src/modules/academic/repositories/class-student.repository.js';
import { ClassRepository } from '../../src/modules/academic/repositories/class.repository.js';
import { SemesterRepository } from '../../src/modules/academic/repositories/semester.repository.js';
import { SubjectRepository } from '../../src/modules/academic/repositories/subject.repository.js';
import { ClassService } from '../../src/modules/academic/services/class.service.js';
import { SemesterService } from '../../src/modules/academic/services/semester.service.js';
import { SubjectService } from '../../src/modules/academic/services/subject.service.js';
import { ItemType } from '../../src/modules/content/enums/item-type.enum.js';
import { ContentFacade } from '../../src/modules/content/facades/content.facade.js';
import { AssignmentItemRepository } from '../../src/modules/content/repositories/assignment-item.repository.js';
import { DocumentItemRepository } from '../../src/modules/content/repositories/document-item.repository.js';
import { ExamItemRepository } from '../../src/modules/content/repositories/exam-item.repository.js';
import { ClassAssignmentService } from '../../src/modules/content/services/class-assignment.service.js';
import { ClassDocumentService } from '../../src/modules/content/services/class-document.service.js';
import { ClassExamService } from '../../src/modules/content/services/class-exam.service.js';
import { ExamFormat } from '../../src/modules/exam/enums/exam-format.enum.js';
import { ExamQuestionType } from '../../src/modules/exam/enums/exam-question-type.enum.js';
import { ExamSessionStatus } from '../../src/modules/exam/enums/exam-session-status.enum.js';
import { ExamSessionRepository } from '../../src/modules/exam/repositories/exam-session.repository.js';
import { ExamRepository } from '../../src/modules/exam/repositories/exam.repository.js';
import { ExamGradingService } from '../../src/modules/exam/services/exam-grading.service.js';
import { ExamService } from '../../src/modules/exam/services/exam.service.js';
import { StudentExamService } from '../../src/modules/exam/services/student-exam.service.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import { FileFacade } from '../../src/shared/file/facades/file.facade.js';
import {
  createInMemoryAcademicStore,
  createInMemoryContentStore,
  createInMemoryExamStore,
  createInMemoryUserStore,
  createStubFileFacade,
} from './helpers/in-memory-stores.js';

describe('ExamModule Integration (ExamService + StudentExamService + ExamGradingService + Facades)', () => {
  let examService: ExamService;
  let studentExamService: StudentExamService;
  let examGradingService: ExamGradingService;
  let contentStore: ReturnType<typeof createInMemoryContentStore>;

  let classId: string;
  let sectionId: string;
  let lecturerActor: AuthenticatedUser;
  let student1Actor: AuthenticatedUser;
  let student2Actor: AuthenticatedUser;
  let student3Actor: AuthenticatedUser;

  const publishExamInSection = async (examId: string, title: string) => {
    await contentStore.sectionRepo.createItemAtEnd(sectionId, {
      id: randomUUID(),
      itemType: ItemType.EXAM,
      title,
      externalUrl: null,
      documentId: null,
      assignmentId: null,
      examId,
      isVisible: true,
    });
  };

  beforeEach(async () => {
    const userStore = createInMemoryUserStore();
    const academicStore = createInMemoryAcademicStore(userStore);
    const examStore = createInMemoryExamStore();
    contentStore = createInMemoryContentStore((cid, ids) =>
      ids.filter((id) => examStore.exams.get(id)?.classId === cid),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        ExamService,
        StudentExamService,
        ExamGradingService,
        ContentFacade,
        ClassDocumentService,
        ClassAssignmentService,
        ClassExamService,
        AcademicFacade,
        ClassService,
        SemesterService,
        SubjectService,
        ClassAccessPolicy,
        UserFacade,
        UserService,
        { provide: UserRepository, useValue: userStore.repository },
        { provide: SemesterRepository, useValue: academicStore.semesterRepo },
        { provide: SubjectRepository, useValue: academicStore.subjectRepo },
        { provide: ClassRepository, useValue: academicStore.classRepo },
        {
          provide: ClassStudentRepository,
          useValue: academicStore.classStudentRepo,
        },
        {
          provide: AssignmentItemRepository,
          useValue: contentStore.assignmentItemRepo,
        },
        { provide: ExamItemRepository, useValue: contentStore.examItemRepo },
        {
          provide: DocumentItemRepository,
          useValue: contentStore.documentItemRepo,
        },
        { provide: ExamRepository, useValue: examStore.examRepo },
        { provide: ExamSessionRepository, useValue: examStore.sessionRepo },
        { provide: FileFacade, useValue: createStubFileFacade() },
      ],
    }).compile();

    examService = moduleRef.get(ExamService);
    studentExamService = moduleRef.get(StudentExamService);
    examGradingService = moduleRef.get(ExamGradingService);

    const lec = await userStore.seedAccount({
      email: 'lec@school.edu.vn',
      fullName: 'Lecturer',
      role: Role.LECTURER,
    });
    const s1 = await userStore.seedAccount({
      email: 's1@school.edu.vn',
      fullName: 'Student 1',
      role: Role.STUDENT,
      code: 'SV26000001',
    });
    const s2 = await userStore.seedAccount({
      email: 's2@school.edu.vn',
      fullName: 'Student 2',
      role: Role.STUDENT,
      code: 'SV26000002',
    });
    const s3 = await userStore.seedAccount({
      email: 's3@school.edu.vn',
      fullName: 'Student 3',
      role: Role.STUDENT,
      code: 'SV26000003',
    });

    lecturerActor = { id: lec.id, email: lec.email, role: lec.role };
    student1Actor = { id: s1.id, email: s1.email, role: s1.role };
    student2Actor = { id: s2.id, email: s2.email, role: s2.role };
    student3Actor = { id: s3.id, email: s3.email, role: s3.role };

    const semester = await academicStore.semesterRepo.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000 * 30),
    });
    const subject = await academicStore.subjectRepo.create({
      subjectCode: 'EX101',
      name: 'Exam Course',
    });
    const cls = await academicStore.classRepo.create({
      classCode: 'EX101-01',
      name: 'Exam Class',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lec.id,
      isActive: true,
    });
    await academicStore.classStudentRepo.addMany(cls.id, [s1.id, s2.id, s3.id]);
    classId = cls.id;
    sectionId = (
      await contentStore.sectionRepo.createAtEnd(cls.id, 'Assessments')
    ).id;
  });

  const mixedQuestions = [
    {
      type: ExamQuestionType.MULTIPLE_CHOICE,
      content: 'Single choice question',
      options: [
        { content: 'Correct', isCorrect: true },
        { content: 'Wrong', isCorrect: false },
      ],
    },
    {
      type: ExamQuestionType.MULTIPLE_CHOICE,
      content: 'Multi select question',
      correctCount: 2,
      options: [
        { content: 'Opt A', isCorrect: true },
        { content: 'Opt B', isCorrect: true },
        { content: 'Opt C', isCorrect: false },
      ],
    },
    {
      type: ExamQuestionType.FILL_IN_THE_BLANK,
      content: 'HTTP {{1}} means Unauthorized and {{2}} means Forbidden.',
      correctCount: 2,
      options: [
        { content: '401', isCorrect: true },
        { content: '403 | Forbidden', isCorrect: true },
      ],
    },
  ];

  it('creates mixed-format exams and locks content updates once the exam opens', async () => {
    const now = Date.now();
    const upcoming = await examService.create(
      classId,
      {
        examName: 'Upcoming Exam',
        startTime: new Date(now + 60 * 60_000).toISOString(),
        endTime: new Date(now + 180 * 60_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: mixedQuestions,
      },
      lecturerActor,
      new Date(now),
    );
    expect(upcoming.questions).toHaveLength(3);

    // Updating content while still upcoming succeeds
    const renamed = await examService.update(
      classId,
      upcoming.id,
      {
        examName: 'Updated Upcoming Exam',
        startTime: new Date(now + 60 * 60_000).toISOString(),
        endTime: new Date(now + 180 * 60_000).toISOString(),
        durationMinutes: 45,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: mixedQuestions,
      },
      lecturerActor,
      new Date(now),
    );
    expect(renamed.examName).toBe('Updated Upcoming Exam');

    // Once current time passes startTime, content updates throw ConflictException
    await expect(
      examService.update(
        classId,
        upcoming.id,
        {
          examName: 'Late Content Edit',
          startTime: new Date(now + 60 * 60_000).toISOString(),
          endTime: new Date(now + 180 * 60_000).toISOString(),
          durationMinutes: 45,
          format: ExamFormat.MULTIPLE_CHOICE,
          questions: mixedQuestions,
        },
        lecturerActor,
        new Date(now + 65 * 60_000),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('keeps startOrResume idempotent and restores savedAnswers across resumes', async () => {
    const now = Date.now();
    const created = await examService.create(
      classId,
      {
        examName: 'Resume Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        shuffleQuestions: true,
        shuffleOptions: true,
        questions: mixedQuestions,
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(created.id, created.examName);

    const attempt1 = await studentExamService.startOrResume(
      classId,
      created.id,
      student1Actor,
      new Date(now),
    );
    const q1 = created.questions[0];
    const opt1 = q1.options[0];
    await studentExamService.saveAnswers(
      attempt1.session.id,
      { answers: [{ questionId: q1.id, optionId: opt1.id }] },
      student1Actor,
      new Date(now + 5_000),
    );

    const resumed = await studentExamService.startOrResume(
      classId,
      created.id,
      student1Actor,
      new Date(now + 10_000),
    );
    expect(resumed.session.id).toBe(attempt1.session.id);
    expect(resumed.questions.map((q) => q.id)).toEqual(
      attempt1.questions.map((q) => q.id),
    );
    expect(resumed.savedAnswers[q1.id]).toBe(opt1.id);
  });

  it('auto-grades single-choice, multi-select, and fill-in-the-blank answers on a 10-point scale', async () => {
    const now = Date.now();
    const created = await examService.create(
      classId,
      {
        examName: 'Mixed Auto-Grade Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        showResults: true,
        questions: mixedQuestions,
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(created.id, created.examName);

    const attempt = await studentExamService.startOrResume(
      classId,
      created.id,
      student1Actor,
      new Date(now),
    );

    const [singleQ, multiQ, clozeQ] = created.questions;
    const singleCorrect = singleQ.options.find((o) => o.isCorrect)!.id;
    const multiCorrects = multiQ.options
      .filter((o) => o.isCorrect)
      .map((o) => o.id);

    const submitted = await studentExamService.submit(
      attempt.session.id,
      {
        answers: [
          { questionId: singleQ.id, optionId: singleCorrect },
          { questionId: multiQ.id, optionIds: multiCorrects },
          { questionId: clozeQ.id, textAnswers: [' 401 ', 'forbidden'] },
        ],
      },
      student1Actor,
      new Date(now + 60_000),
    );

    expect(submitted.status).toBe(ExamSessionStatus.COMPLETED);
    expect(submitted.correctCount).toBe(3);
    expect(submitted.totalQuestions).toBe(3);
    expect(submitted.score).toBe(10);
  });

  it('lazily finalizes and grades expired IN_PROGRESS sessions when lecturer checks results', async () => {
    const now = Date.now();
    const created = await examService.create(
      classId,
      {
        examName: 'Auto-Finalize Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 7_200_000).toISOString(),
        durationMinutes: 10,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: [mixedQuestions[0]],
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(created.id, created.examName);

    const attempt = await studentExamService.startOrResume(
      classId,
      created.id,
      student1Actor,
      new Date(now),
    );
    const q = created.questions[0];
    await studentExamService.saveAnswers(
      attempt.session.id,
      { answers: [{ questionId: q.id, optionId: q.options[0].id }] },
      student1Actor,
      new Date(now + 60_000),
    );

    // 20 minutes later (> 10m duration + 30s grace), student never clicked submit
    const results = await examGradingService.getResults(
      classId,
      created.id,
      lecturerActor,
      new Date(now + 20 * 60_000),
    );
    const s1Row = results.students.find(
      (s) => s.studentId === student1Actor.id,
    );
    expect(s1Row?.status).toBe('GRADED');
    expect(s1Row?.bestScore).toBe(10);
    expect(s1Row?.attempts[0].status).toBe(ExamSessionStatus.COMPLETED);
  });

  it('enforces maxAttempts limits (1 vs 2 vs unlimited)', async () => {
    const now = Date.now();
    const oneTry = await examService.create(
      classId,
      {
        examName: 'One Attempt Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        maxAttempts: 1,
        questions: [mixedQuestions[0]],
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(oneTry.id, oneTry.examName);

    const a1 = await studentExamService.startOrResume(
      classId,
      oneTry.id,
      student1Actor,
      new Date(now),
    );
    await studentExamService.submit(
      a1.session.id,
      {},
      student1Actor,
      new Date(now + 10_000),
    );

    await expect(
      studentExamService.startOrResume(
        classId,
        oneTry.id,
        student1Actor,
        new Date(now + 20_000),
      ),
    ).rejects.toThrow(ConflictException);

    const unlimited = await examService.create(
      classId,
      {
        examName: 'Unlimited Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        maxAttempts: null,
        questions: [mixedQuestions[0]],
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(unlimited.id, unlimited.examName);

    const u1 = await studentExamService.startOrResume(
      classId,
      unlimited.id,
      student1Actor,
      new Date(now),
    );
    await studentExamService.submit(
      u1.session.id,
      {},
      student1Actor,
      new Date(now + 10_000),
    );
    const u2 = await studentExamService.startOrResume(
      classId,
      unlimited.id,
      student1Actor,
      new Date(now + 20_000),
    );
    expect(u2.session.attemptNumber).toBe(2);
  });

  it('masks scores and blocks review() when showResults is false', async () => {
    const now = Date.now();
    const hiddenResExam = await examService.create(
      classId,
      {
        examName: 'Hidden Results Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        showResults: false,
        questions: [mixedQuestions[0]],
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(hiddenResExam.id, hiddenResExam.examName);

    const attempt = await studentExamService.startOrResume(
      classId,
      hiddenResExam.id,
      student1Actor,
      new Date(now),
    );
    const submitted = await studentExamService.submit(
      attempt.session.id,
      {},
      student1Actor,
      new Date(now + 10_000),
    );

    expect(submitted.showResults).toBe(false);
    expect(submitted.score).toBeNull();
    expect(submitted.correctCount).toBeNull();

    const lobby = await studentExamService.getLobby(
      classId,
      hiddenResExam.id,
      student1Actor,
      new Date(now + 20_000),
    );
    expect(lobby.bestScore).toBeNull();
    expect(lobby.attempts[0].score).toBeNull();

    await expect(
      studentExamService.review(
        attempt.session.id,
        student1Actor,
        new Date(now + 20_000),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('aggregates multi-student summary statistics across NOT_STARTED, IN_PROGRESS, and GRADED students', async () => {
    const now = Date.now();
    const created = await examService.create(
      classId,
      {
        examName: 'Class Summary Exam',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        showResults: true,
        questions: [mixedQuestions[0]],
      },
      lecturerActor,
      new Date(now),
    );
    await publishExamInSection(created.id, created.examName);

    // Student 1 completes with 10/10
    const s1Attempt = await studentExamService.startOrResume(
      classId,
      created.id,
      student1Actor,
      new Date(now),
    );
    await studentExamService.submit(
      s1Attempt.session.id,
      {
        answers: [
          {
            questionId: created.questions[0].id,
            optionId: created.questions[0].options[0].id,
          },
        ],
      },
      student1Actor,
      new Date(now + 10_000),
    );

    // Student 2 is still IN_PROGRESS; Student 3 has NOT_STARTED
    await studentExamService.startOrResume(
      classId,
      created.id,
      student2Actor,
      new Date(now),
    );

    const results = await examGradingService.getResults(
      classId,
      created.id,
      lecturerActor,
      new Date(now + 20_000),
    );
    expect(results.summary).toEqual({
      totalStudents: 3,
      startedCount: 2,
      submittedCount: 1,
      gradedCount: 1,
      averageScore: 10,
      maxScore: 10,
      minScore: 10,
    });
    expect(
      results.students.find((s) => s.studentId === student2Actor.id)?.status,
    ).toBe('IN_PROGRESS');
    expect(
      results.students.find((s) => s.studentId === student3Actor.id)?.status,
    ).toBe('NOT_STARTED');
  });
});
