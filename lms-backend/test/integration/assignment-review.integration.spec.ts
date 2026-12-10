import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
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
import { AssignmentStatus } from '../../src/modules/assignment/enums/assignment-status.enum.js';
import { SubmissionType } from '../../src/modules/assignment/enums/submission-type.enum.js';
import { AssignmentRepository } from '../../src/modules/assignment/repositories/assignment.repository.js';
import { SubmissionRepository } from '../../src/modules/assignment/repositories/submission.repository.js';
import { AssignmentService } from '../../src/modules/assignment/services/assignment.service.js';
import { SubmissionReviewService } from '../../src/modules/assignment/services/submission-review.service.js';
import { SubmissionService } from '../../src/modules/assignment/services/submission.service.js';
import { ContentFacade } from '../../src/modules/content/facades/content.facade.js';
import { AssignmentItemRepository } from '../../src/modules/content/repositories/assignment-item.repository.js';
import { DocumentItemRepository } from '../../src/modules/content/repositories/document-item.repository.js';
import { ExamItemRepository } from '../../src/modules/content/repositories/exam-item.repository.js';
import { ClassAssignmentService } from '../../src/modules/content/services/class-assignment.service.js';
import { ClassDocumentService } from '../../src/modules/content/services/class-document.service.js';
import { ClassExamService } from '../../src/modules/content/services/class-exam.service.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import { ZaloFacade } from '../../src/modules/zalo/index.js';
import { FileFacade } from '../../src/shared/file/facades/file.facade.js';
import {
  createInMemoryAcademicStore,
  createInMemoryAssignmentStore,
  createInMemoryContentStore,
  createInMemoryUserStore,
  createStubFileFacade,
  createStubZaloFacade,
} from './helpers/in-memory-stores.js';

describe('AssignmentModule Integration (Assignment + Submission + Review + ContentFacade + AcademicFacade)', () => {
  let assignmentService: AssignmentService;
  let submissionService: SubmissionService;
  let reviewService: SubmissionReviewService;
  let contentStore: ReturnType<typeof createInMemoryContentStore>;

  let classId: string;
  let secondClassId: string;
  let sectionId: string;
  let secondSectionId: string;
  let lecturerActor: AuthenticatedUser;
  let studentActor: AuthenticatedUser;

  const publishAssignmentItems = async (assignmentId: string) => {
    for (const [id, item] of contentStore.items.entries()) {
      if (item.assignmentId === assignmentId) {
        await contentStore.sectionRepo.updateItem(id, { isVisible: true });
      }
    }
  };

  beforeEach(async () => {
    const userStore = createInMemoryUserStore();
    const academicStore = createInMemoryAcademicStore(userStore);
    contentStore = createInMemoryContentStore();
    const assignmentStore = createInMemoryAssignmentStore(userStore);

    const moduleRef = await Test.createTestingModule({
      providers: [
        AssignmentService,
        SubmissionService,
        SubmissionReviewService,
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
        { provide: FileFacade, useValue: createStubFileFacade() },
        { provide: ZaloFacade, useValue: createStubZaloFacade() },
      ],
    }).compile();

    assignmentService = moduleRef.get(AssignmentService);
    submissionService = moduleRef.get(SubmissionService);
    reviewService = moduleRef.get(SubmissionReviewService);

    const lec = await userStore.seedAccount({
      email: 'lec@school.edu.vn',
      fullName: 'Lecturer',
      role: Role.LECTURER,
    });
    const stu = await userStore.seedAccount({
      email: 'stu@school.edu.vn',
      fullName: 'Student',
      role: Role.STUDENT,
    });
    lecturerActor = { id: lec.id, email: lec.email, role: lec.role };
    studentActor = { id: stu.id, email: stu.email, role: stu.role };

    const semester = await academicStore.semesterRepo.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000 * 30),
    });
    const subject = await academicStore.subjectRepo.create({
      subjectCode: 'AS101',
      name: 'Assignment Course',
    });
    const c1 = await academicStore.classRepo.create({
      classCode: 'AS101-01',
      name: 'Class One',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lec.id,
      isActive: true,
    });
    const c2 = await academicStore.classRepo.create({
      classCode: 'AS101-02',
      name: 'Class Two',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lec.id,
      isActive: true,
    });
    await academicStore.classStudentRepo.add(c1.id, stu.id);
    await academicStore.classStudentRepo.add(c2.id, stu.id);

    classId = c1.id;
    secondClassId = c2.id;
    sectionId = (
      await contentStore.sectionRepo.createAtEnd(c1.id, 'Section 1')
    ).id;
    secondSectionId = (
      await contentStore.sectionRepo.createAtEnd(c2.id, 'Section 1')
    ).id;
  });

  const openWindow = () => ({
    openAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    endAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });

  it('places created assignment hidden in section until published, then allows student access', async () => {
    const { openAt, endAt } = openWindow();
    const created = await assignmentService.create(
      classId,
      {
        title: 'HW 1',
        instruction: 'Explain testing pyramid',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );

    await expect(
      assignmentService.findOne(classId, created.id, studentActor),
    ).rejects.toThrow(NotFoundException);

    await publishAssignmentItems(created.id);

    const visible = await assignmentService.findOne(
      classId,
      created.id,
      studentActor,
    );
    expect(visible.id).toBe(created.id);
  });

  it('transitions AssignmentStatus through OPEN -> SUBMITTED -> GRADED across services', async () => {
    const { openAt, endAt } = openWindow();
    const created = await assignmentService.create(
      classId,
      {
        title: 'HW 2',
        instruction: 'Lifecycle test',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );
    await publishAssignmentItems(created.id);

    const beforeSubmit = await assignmentService.findOne(
      classId,
      created.id,
      studentActor,
    );
    expect(beforeSubmit.status).toBe(AssignmentStatus.OPEN);

    const sub = await submissionService.submit(
      classId,
      created.id,
      { fileIds: [], answerText: 'My first draft' },
      studentActor,
    );
    const afterSubmit = await assignmentService.findOne(
      classId,
      created.id,
      studentActor,
    );
    expect(afterSubmit.status).toBe(AssignmentStatus.SUBMITTED);

    await reviewService.grade(
      classId,
      created.id,
      sub.id,
      { score: 9.0, comment: 'Great' },
      lecturerActor,
    );
    const afterGrade = await assignmentService.findOne(
      classId,
      created.id,
      studentActor,
    );
    expect(afterGrade.status).toBe(AssignmentStatus.GRADED);
    expect(afterGrade.mySubmission?.score).toBe(9.0);
  });

  it('allows resubmission while open and blocks submissions before openAt or after endAt', async () => {
    const now = Date.now();
    const futureOpen = new Date(now + 3600_000).toISOString();
    const futureEnd = new Date(now + 7200_000).toISOString();
    const upcoming = await assignmentService.create(
      classId,
      {
        title: 'Future HW',
        instruction: 'Wait for openAt',
        openAt: futureOpen,
        endAt: futureEnd,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );

    await expect(
      submissionService.submit(
        classId,
        upcoming.id,
        { fileIds: [], answerText: 'Too early' },
        studentActor,
        new Date(now),
      ),
    ).rejects.toThrow(BadRequestException);

    // Within open window -> submit then edit
    const v1 = await submissionService.submit(
      classId,
      upcoming.id,
      { fileIds: [], answerText: 'Draft 1' },
      studentActor,
      new Date(now + 4000_000),
    );
    const v2 = await submissionService.submit(
      classId,
      upcoming.id,
      { fileIds: [], answerText: 'Draft 2' },
      studentActor,
      new Date(now + 4500_000),
    );
    expect(v2.id).toBe(v1.id);
    expect(v2.answerText).toBe('Draft 2');

    // Past deadline -> blocked
    await expect(
      submissionService.submit(
        classId,
        upcoming.id,
        { fileIds: [], answerText: 'Too late' },
        studentActor,
        new Date(now + 9000_000),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('locks a submission from further student edits once graded by the lecturer', async () => {
    const { openAt, endAt } = openWindow();
    const created = await assignmentService.create(
      classId,
      {
        title: 'Graded Lock HW',
        instruction: 'Cannot edit after grading',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );

    const sub = await submissionService.submit(
      classId,
      created.id,
      { fileIds: [], answerText: 'Initial work' },
      studentActor,
    );
    await reviewService.grade(
      classId,
      created.id,
      sub.id,
      { score: 8, comment: 'Locked now' },
      lecturerActor,
    );

    await expect(
      submissionService.submit(
        classId,
        created.id,
        { fileIds: [], answerText: 'Trying to overwrite' },
        studentActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('aggregates myAssignments, mySubmissions, and lecturerQueue across multiple classes', async () => {
    const { openAt, endAt } = openWindow();
    const a1 = await assignmentService.create(
      classId,
      {
        title: 'Class 1 HW',
        instruction: 'Work 1',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );
    const a2 = await assignmentService.create(
      secondClassId,
      {
        title: 'Class 2 HW',
        instruction: 'Work 2',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId: secondSectionId,
      },
      lecturerActor,
    );

    await submissionService.submit(
      classId,
      a1.id,
      { fileIds: [], answerText: 'Ans 1' },
      studentActor,
    );
    await submissionService.submit(
      secondClassId,
      a2.id,
      { fileIds: [], answerText: 'Ans 2' },
      studentActor,
    );

    expect(await reviewService.myAssignments(studentActor)).toHaveLength(2);
    expect(await reviewService.mySubmissions(studentActor)).toHaveLength(2);

    const queue = await reviewService.lecturerQueue(
      [classId, secondClassId],
      lecturerActor,
    );
    expect(queue).toHaveLength(2);
    expect(queue.map((q) => q.assignment.title).sort()).toEqual([
      'Class 1 HW',
      'Class 2 HW',
    ]);
  });

  it('blocks deleting an assignment with submissions (ConflictException) and soft-deletes an empty one', async () => {
    const { openAt, endAt } = openWindow();
    const withSub = await assignmentService.create(
      classId,
      {
        title: 'With Submission',
        instruction: 'Do not delete',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );
    await submissionService.submit(
      classId,
      withSub.id,
      { fileIds: [], answerText: 'Submitted' },
      studentActor,
    );

    await expect(
      assignmentService.remove(classId, withSub.id, lecturerActor),
    ).rejects.toThrow(ConflictException);

    const empty = await assignmentService.create(
      classId,
      {
        title: 'Empty HW',
        instruction: 'Can delete',
        openAt,
        endAt,
        submissionType: SubmissionType.TEXT,
        acceptedExtensions: [],
        fileIds: [],
        sectionId,
      },
      lecturerActor,
    );
    await assignmentService.remove(classId, empty.id, lecturerActor);

    expect(
      await contentStore.assignmentItemRepo.existsInClass(classId, empty.id),
    ).toBe(false);
  });
});
