import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import { AssignmentFacade } from '../../src/modules/assignment/facades/assignment.facade.js';
import { ItemType } from '../../src/modules/content/enums/item-type.enum.js';
import { ContentFacade } from '../../src/modules/content/facades/content.facade.js';
import { AssignmentItemRepository } from '../../src/modules/content/repositories/assignment-item.repository.js';
import { DocumentItemRepository } from '../../src/modules/content/repositories/document-item.repository.js';
import { ExamItemRepository } from '../../src/modules/content/repositories/exam-item.repository.js';
import { SectionRepository } from '../../src/modules/content/repositories/section.repository.js';
import { ClassAssignmentService } from '../../src/modules/content/services/class-assignment.service.js';
import { ClassDocumentService } from '../../src/modules/content/services/class-document.service.js';
import { ClassExamService } from '../../src/modules/content/services/class-exam.service.js';
import { ContentNotifier } from '../../src/modules/content/services/content-notifier.service.js';
import { SectionService } from '../../src/modules/content/services/section.service.js';
import { ExamFacade } from '../../src/modules/exam/facades/exam.facade.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import {
  createInMemoryAcademicStore,
  createInMemoryContentStore,
  createInMemoryUserStore,
} from './helpers/in-memory-stores.js';

describe('ContentModule Integration (SectionService + ClassAssignment/Exam + ContentFacade + AcademicFacade)', () => {
  let sectionService: SectionService;
  let contentFacade: ContentFacade;
  let mockNotifier: {
    notifySectionOpened: ReturnType<typeof vi.fn>;
    notifyItemOpened: ReturnType<typeof vi.fn>;
  };

  let classId: string;
  let lecturerActor: AuthenticatedUser;
  let studentActor: AuthenticatedUser;
  let outsiderActor: AuthenticatedUser;

  beforeEach(async () => {
    const userStore = createInMemoryUserStore();
    const academicStore = createInMemoryAcademicStore(userStore);
    const contentStore = createInMemoryContentStore();
    mockNotifier = {
      notifySectionOpened: vi.fn().mockResolvedValue(undefined),
      notifyItemOpened: vi.fn().mockResolvedValue(undefined),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        SectionService,
        ClassDocumentService,
        ClassAssignmentService,
        ClassExamService,
        ContentFacade,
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
        { provide: SectionRepository, useValue: contentStore.sectionRepo },
        {
          provide: AssignmentItemRepository,
          useValue: contentStore.assignmentItemRepo,
        },
        { provide: ExamItemRepository, useValue: contentStore.examItemRepo },
        {
          provide: DocumentItemRepository,
          useValue: contentStore.documentItemRepo,
        },
        { provide: ContentNotifier, useValue: mockNotifier },
        {
          provide: AssignmentFacade,
          useValue: { findSchedules: vi.fn().mockResolvedValue(new Map()) },
        },
        {
          provide: ExamFacade,
          useValue: { findSchedules: vi.fn().mockResolvedValue(new Map()) },
        },
      ],
    }).compile();

    sectionService = moduleRef.get(SectionService);
    contentFacade = moduleRef.get(ContentFacade);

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
    const out = await userStore.seedAccount({
      email: 'out@school.edu.vn',
      fullName: 'Outsider',
      role: Role.STUDENT,
    });
    lecturerActor = { id: lec.id, email: lec.email, role: lec.role };
    studentActor = { id: stu.id, email: stu.email, role: stu.role };
    outsiderActor = { id: out.id, email: out.email, role: out.role };

    const semester = await academicStore.semesterRepo.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000 * 30),
    });
    const subject = await academicStore.subjectRepo.create({
      subjectCode: 'CT101',
      name: 'Content Course',
    });
    const cls = await academicStore.classRepo.create({
      classCode: 'CT101-01',
      name: 'Content Class',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lec.id,
      isActive: true,
    });
    await academicStore.classStudentRepo.add(cls.id, stu.id);
    classId = cls.id;
  });

  it('creates ASSIGNMENT and EXAM items hidden from students while keeping them visible to the lecturer', async () => {
    const section = await sectionService.create(
      classId,
      { title: 'Module 1' },
      lecturerActor,
    );
    const examId = randomUUID();
    const itemId = randomUUID();

    await sectionService.createItem(
      classId,
      section.id,
      {
        id: itemId,
        itemType: ItemType.EXAM,
        title: 'Quiz 1',
        examId,
      },
      lecturerActor,
    );

    const staffViews = await sectionService.findByClass(classId, lecturerActor);
    expect(staffViews[0].items).toHaveLength(1);
    expect(staffViews[0].items[0].isVisible).toBe(false);

    const studentViews = await sectionService.findByClass(
      classId,
      studentActor,
    );
    expect(studentViews[0].items).toHaveLength(0);
    expect(
      await contentFacade.isExamInClass(classId, examId, { visibleOnly: true }),
    ).toBe(false);
  });

  it('publishes a hidden item to students and fires ContentNotifier.notifyItemOpened', async () => {
    const section = await sectionService.create(
      classId,
      { title: 'Module 1' },
      lecturerActor,
    );
    const examId = randomUUID();
    const itemId = randomUUID();

    await sectionService.createItem(
      classId,
      section.id,
      { id: itemId, itemType: ItemType.EXAM, title: 'Midterm', examId },
      lecturerActor,
    );

    await sectionService.updateItem(
      classId,
      section.id,
      itemId,
      { isVisible: true },
      lecturerActor,
    );

    const studentViews = await sectionService.findByClass(
      classId,
      studentActor,
    );
    expect(studentViews[0].items).toHaveLength(1);
    expect(
      await contentFacade.isExamInClass(classId, examId, { visibleOnly: true }),
    ).toBe(true);
    expect(mockNotifier.notifyItemOpened).toHaveBeenCalledTimes(1);
  });

  it('hides all items inside a hidden section across both SectionService and ContentFacade', async () => {
    const section = await sectionService.create(
      classId,
      { title: 'Module 1' },
      lecturerActor,
    );
    const assignmentId = randomUUID();
    await contentFacade.addAssignmentToSection(
      classId,
      section.id,
      assignmentId,
      'HW 1',
    );
    const staffBefore = await sectionService.findByClass(
      classId,
      lecturerActor,
    );
    const itemId = staffBefore[0].items[0].id;
    await sectionService.updateItem(
      classId,
      section.id,
      itemId,
      { isVisible: true },
      lecturerActor,
    );

    expect(
      await contentFacade.isAssignmentInClass(classId, assignmentId, {
        visibleOnly: true,
      }),
    ).toBe(true);

    // Hide the parent section -> student & visibleOnly facade queries see nothing
    await sectionService.updateSection(
      classId,
      section.id,
      { isVisible: false },
      lecturerActor,
    );

    expect(await sectionService.findByClass(classId, studentActor)).toEqual([]);
    expect(
      await contentFacade.isAssignmentInClass(classId, assignmentId, {
        visibleOnly: true,
      }),
    ).toBe(false);
  });

  it('creates VIDEO items immediately visible when YouTube URL is valid and rejects invalid URLs', async () => {
    const section = await sectionService.create(
      classId,
      { title: 'Videos' },
      lecturerActor,
    );

    await expect(
      sectionService.createItem(
        classId,
        section.id,
        {
          id: randomUUID(),
          itemType: ItemType.VIDEO,
          title: 'Bad Video',
          externalUrl: 'https://not-youtube.example.com/v.mp4',
        },
        lecturerActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await sectionService.createItem(
      classId,
      section.id,
      {
        id: randomUUID(),
        itemType: ItemType.VIDEO,
        title: 'Lecture 1',
        externalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
      lecturerActor,
    );

    const studentViews = await sectionService.findByClass(
      classId,
      studentActor,
    );
    expect(studentViews[0].items).toHaveLength(1);
    expect(studentViews[0].items[0].isVisible).toBe(true);
  });

  it('allows enrolled students to toggle completion idempotently while blocking hidden items and outsiders', async () => {
    const section = await sectionService.create(
      classId,
      { title: 'Week 1' },
      lecturerActor,
    );
    const videoId = randomUUID();
    await sectionService.createItem(
      classId,
      section.id,
      {
        id: videoId,
        itemType: ItemType.VIDEO,
        title: 'Intro',
        externalUrl: 'https://youtu.be/dQw4w9WgXcQ',
      },
      lecturerActor,
    );
    const hiddenItemId = randomUUID();
    await sectionService.createItem(
      classId,
      section.id,
      {
        id: hiddenItemId,
        itemType: ItemType.EXAM,
        title: 'Hidden Quiz',
        examId: randomUUID(),
      },
      lecturerActor,
    );

    await sectionService.setItemCompleted(
      classId,
      videoId,
      { isCompleted: true },
      studentActor,
    );
    const afterFirst = await sectionService.findByClass(classId, studentActor);
    expect(afterFirst[0].items[0].isCompleted).toBe(true);

    // Idempotent repeat call succeeds
    await sectionService.setItemCompleted(
      classId,
      videoId,
      { isCompleted: true },
      studentActor,
    );

    await expect(
      sectionService.setItemCompleted(
        classId,
        hiddenItemId,
        { isCompleted: true },
        studentActor,
      ),
    ).rejects.toThrow();

    await expect(
      sectionService.setItemCompleted(
        classId,
        videoId,
        { isCompleted: true },
        outsiderActor,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('reorders sections and items while rejecting unknown ids', async () => {
    const s1 = await sectionService.create(
      classId,
      { title: 'First' },
      lecturerActor,
    );
    const s2 = await sectionService.create(
      classId,
      { title: 'Second' },
      lecturerActor,
    );

    const reordered = await sectionService.reorderSections(
      classId,
      { ids: [s2.id, s1.id] },
      lecturerActor,
    );
    expect(reordered.map((s) => s.id)).toEqual([s2.id, s1.id]);

    const i1 = randomUUID();
    const i2 = randomUUID();
    await sectionService.createItem(
      classId,
      s1.id,
      {
        id: i1,
        itemType: ItemType.VIDEO,
        title: 'V1',
        externalUrl: 'https://youtu.be/dQw4w9WgXcQ',
      },
      lecturerActor,
    );
    await sectionService.createItem(
      classId,
      s1.id,
      {
        id: i2,
        itemType: ItemType.VIDEO,
        title: 'V2',
        externalUrl: 'https://youtu.be/oHg5SJYRHA0',
      },
      lecturerActor,
    );

    const itemReordered = await sectionService.reorderItems(
      classId,
      s1.id,
      { ids: [i2, i1] },
      lecturerActor,
    );
    const targetSection = itemReordered.find((s) => s.id === s1.id);
    expect(targetSection?.items.map((i) => i.id)).toEqual([i2, i1]);

    await expect(
      sectionService.reorderSections(
        classId,
        { ids: [randomUUID()] },
        lecturerActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
