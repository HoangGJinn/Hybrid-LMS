import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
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
import { SubmissionType } from '../../src/modules/assignment/enums/submission-type.enum.js';
import { AssignmentFacade } from '../../src/modules/assignment/facades/assignment.facade.js';
import { AssignmentRepository } from '../../src/modules/assignment/repositories/assignment.repository.js';
import { SubmissionRepository } from '../../src/modules/assignment/repositories/submission.repository.js';
import { AssignmentService } from '../../src/modules/assignment/services/assignment.service.js';
import { SubmissionReviewService } from '../../src/modules/assignment/services/submission-review.service.js';
import { SubmissionService } from '../../src/modules/assignment/services/submission.service.js';
import { CalendarService } from '../../src/modules/calendar/services/calendar.service.js';
import { ItemType } from '../../src/modules/content/enums/item-type.enum.js';
import { ContentFacade } from '../../src/modules/content/facades/content.facade.js';
import { AssignmentItemRepository } from '../../src/modules/content/repositories/assignment-item.repository.js';
import { DocumentItemRepository } from '../../src/modules/content/repositories/document-item.repository.js';
import { ExamItemRepository } from '../../src/modules/content/repositories/exam-item.repository.js';
import { ClassAssignmentService } from '../../src/modules/content/services/class-assignment.service.js';
import { ClassDocumentService } from '../../src/modules/content/services/class-document.service.js';
import { ClassExamService } from '../../src/modules/content/services/class-exam.service.js';
import { ExamFormat } from '../../src/modules/exam/enums/exam-format.enum.js';
import { ExamFacade } from '../../src/modules/exam/facades/exam.facade.js';
import { ExamSessionRepository } from '../../src/modules/exam/repositories/exam-session.repository.js';
import { ExamRepository } from '../../src/modules/exam/repositories/exam.repository.js';
import { ExamService } from '../../src/modules/exam/services/exam.service.js';
import { StudentExamService } from '../../src/modules/exam/services/student-exam.service.js';
import { GradebookRepository } from '../../src/modules/gradebook/repositories/gradebook.repository.js';
import { GradebookService } from '../../src/modules/gradebook/services/gradebook.service.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import { ZaloFacade } from '../../src/modules/zalo/index.js';
import { FileFacade } from '../../src/shared/file/facades/file.facade.js';
import {
  createInMemoryAcademicStore,
  createInMemoryAssignmentStore,
  createInMemoryContentStore,
  createInMemoryExamStore,
  createInMemoryGradebookStore,
  createInMemoryUserStore,
  createStubFileFacade,
  createStubZaloFacade,
} from './helpers/in-memory-stores.js';

describe('Gradebook & Calendar Integration (GradebookService + CalendarService + Facades)', () => {
  let gradebookService: GradebookService;
  let calendarService: CalendarService;
  let assignmentService: AssignmentService;
  let examService: ExamService;
  let contentStore: ReturnType<typeof createInMemoryContentStore>;
  let gradebookStore: ReturnType<typeof createInMemoryGradebookStore>;

  let classId: string;
  let sectionId: string;
  let lecturerActor: AuthenticatedUser;
  let studentActor: AuthenticatedUser;
  let outsiderStudentActor: AuthenticatedUser;

  beforeEach(async () => {
    const userStore = createInMemoryUserStore();
    const academicStore = createInMemoryAcademicStore(userStore);
    const assignmentStore = createInMemoryAssignmentStore(userStore);
    const examStore = createInMemoryExamStore();
    contentStore = createInMemoryContentStore((cid, ids) =>
      ids.filter((id) => examStore.exams.get(id)?.classId === cid),
    );
    gradebookStore = createInMemoryGradebookStore({
      classCode: 'GC101-01',
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        GradebookService,
        CalendarService,
        AssignmentService,
        SubmissionService,
        SubmissionReviewService,
        AssignmentFacade,
        ExamService,
        StudentExamService,
        ExamFacade,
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
        {
          provide: AssignmentRepository,
          useValue: assignmentStore.assignmentRepo,
        },
        {
          provide: SubmissionRepository,
          useValue: assignmentStore.submissionRepo,
        },
        { provide: ExamRepository, useValue: examStore.examRepo },
        { provide: ExamSessionRepository, useValue: examStore.sessionRepo },
        { provide: GradebookRepository, useValue: gradebookStore.repository },
        { provide: FileFacade, useValue: createStubFileFacade() },
        { provide: ZaloFacade, useValue: createStubZaloFacade() },
      ],
    }).compile();

    gradebookService = moduleRef.get(GradebookService);
    calendarService = moduleRef.get(CalendarService);
    assignmentService = moduleRef.get(AssignmentService);
    examService = moduleRef.get(ExamService);

    const lec = await userStore.seedAccount({
      email: 'lec@school.edu.vn',
      fullName: 'Lecturer',
      role: Role.LECTURER,
    });
    const stu = await userStore.seedAccount({
      email: 'stu@school.edu.vn',
      fullName: 'Student One',
      role: Role.STUDENT,
      code: 'SV26000001',
    });
    const out = await userStore.seedAccount({
      email: 'out@school.edu.vn',
      fullName: 'Outsider',
      role: Role.STUDENT,
      code: 'SV26000002',
    });
    lecturerActor = { id: lec.id, email: lec.email, role: lec.role };
    studentActor = { id: stu.id, email: stu.email, role: stu.role };
    outsiderStudentActor = { id: out.id, email: out.email, role: out.role };

    const semester = await academicStore.semesterRepo.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000 * 30),
    });
    const subject = await academicStore.subjectRepo.create({
      subjectCode: 'GC101',
      name: 'Gradebook & Calendar',
    });
    const cls = await academicStore.classRepo.create({
      classCode: 'GC101-01',
      name: 'GC Class',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lec.id,
      isActive: true,
    });
    await academicStore.classStudentRepo.add(cls.id, stu.id);
    classId = cls.id;
    sectionId = (
      await contentStore.sectionRepo.createAtEnd(cls.id, 'Main')
    ).id;
  });

  it('computes sorted gradebook columns, filtered rows, pagination, and class summary', async () => {
    const colExamId = randomUUID();
    const colHwId = randomUUID();
    gradebookStore.state.columns = [
      {
        id: colExamId,
        label: 'GK',
        title: 'Final Exam',
        kind: 'midterm',
        sectionId,
        sectionName: 'Main',
        order: 2,
      },
      {
        id: colHwId,
        label: 'BT1',
        title: 'Lab 1',
        kind: 'assignment',
        sectionId,
        sectionName: 'Main',
        order: 1,
      },
    ];
    gradebookStore.state.students = [
      {
        id: 'stu-b',
        studentCode: 'SV26000002',
        fullName: 'Tran Van B',
      },
      {
        id: 'stu-a',
        studentCode: 'SV26000001',
        fullName: 'Nguyen Van A',
      },
    ];
    gradebookStore.state.scores = [
      { studentId: 'stu-a', columnId: colHwId, score: 8 },
      { studentId: 'stu-a', columnId: colExamId, score: 10 },
      { studentId: 'stu-b', columnId: colHwId, score: 6 },
    ];

    const full = await gradebookService.getGradebook(
      classId,
      { page: 1, limit: 10 },
      lecturerActor,
    );
    expect(full.columns.map((c) => c.id)).toEqual([colHwId, colExamId]);
    expect(full.rows.map((r) => r.studentCode)).toEqual([
      'SV26000001',
      'SV26000002',
    ]);
    expect(full.rows[0].processAvg).toBe(8);
    expect(full.rows[0].testAvg).toBe(10);
    expect(full.summary.studentCount).toBe(2);

    const searched = await gradebookService.getGradebook(
      classId,
      { page: 1, limit: 10, search: 'Nguyen' },
      lecturerActor,
    );
    expect(searched.total).toBe(1);
    expect(searched.rows[0].studentCode).toBe('SV26000001');
  });

  it('exports gradebook workbook for owning lecturer and blocks students via ClassAccessPolicy', async () => {
    gradebookStore.state.students = [
      {
        id: studentActor.id,
        studentCode: 'SV26000001',
        fullName: 'Student One',
      },
    ];

    await expect(
      gradebookService.exportGradebook(classId, studentActor),
    ).rejects.toThrow(ForbiddenException);

    const exported = await gradebookService.exportGradebook(
      classId,
      lecturerActor,
    );
    expect(exported.fileName).toBe('Bang-diem-GC101-01.xlsx');
    expect(exported.buffer.byteLength).toBeGreaterThan(0);
  });

  it('merges assignment and exam events chronologically across facades and filters by date range', async () => {
    const now = Date.now();
    const hw = await assignmentService.create(
      classId,
      {
        title: 'Lab Calendar',
        instruction: 'Check due date',
        openAt: new Date(now - 3_600_000).toISOString(),
        endAt: new Date(now + 48 * 3_600_000).toISOString(),
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );
    for (const [id, item] of contentStore.items.entries()) {
      if (item.assignmentId === hw.id) {
        await contentStore.sectionRepo.updateItem(id, { isVisible: true });
      }
    }

    const exam = await examService.create(
      classId,
      {
        examName: 'Quiz Calendar',
        startTime: new Date(now + 12 * 3_600_000).toISOString(),
        endTime: new Date(now + 14 * 3_600_000).toISOString(),
        durationMinutes: 30,
        format: ExamFormat.MULTIPLE_CHOICE,
        questions: [
          {
            content: 'Q1',
            options: [
              { content: 'Yes', isCorrect: true },
              { content: 'No', isCorrect: false },
            ],
          },
        ],
      },
      lecturerActor,
      new Date(now),
    );
    await contentStore.sectionRepo.createItemAtEnd(sectionId, {
      id: randomUUID(),
      itemType: ItemType.EXAM,
      title: exam.examName,
      externalUrl: null,
      documentId: null,
      assignmentId: null,
      examId: exam.id,
      isVisible: true,
    });

    const allEvents = await calendarService.listMyEvents(studentActor, {});
    expect(allEvents).toHaveLength(2);
    expect(allEvents[0].title).toBe('Quiz Calendar');
    expect(allEvents[1].title).toBe('Lab Calendar');
    expect(allEvents[0].classCode).toBe('GC101-01');

    // Range covering only the exam (next 24h)
    const narrowed = await calendarService.listMyEvents(studentActor, {
      from: new Date(now).toISOString(),
      to: new Date(now + 24 * 3_600_000).toISOString(),
    });
    expect(narrowed).toHaveLength(1);
    expect(narrowed[0].title).toBe('Quiz Calendar');
  });

  it('validates calendar range order and returns empty list for students without enrollments', async () => {
    const now = Date.now();
    await expect(
      calendarService.listMyEvents(studentActor, {
        from: new Date(now + 10_000).toISOString(),
        to: new Date(now).toISOString(),
      }),
    ).rejects.toThrow(BadRequestException);

    expect(
      await calendarService.listMyEvents(outsiderStudentActor, {}),
    ).toEqual([]);
  });
});
