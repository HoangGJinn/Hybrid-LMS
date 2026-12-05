import 'reflect-metadata';
import {
  BadRequestException,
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
import { ParticipantService } from '../../src/modules/academic/services/participant.service.js';
import { SemesterService } from '../../src/modules/academic/services/semester.service.js';
import { SubjectService } from '../../src/modules/academic/services/subject.service.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import {
  createInMemoryAcademicStore,
  createInMemoryUserStore,
} from './helpers/in-memory-stores.js';

describe('AcademicModule Integration (Class + Participant + ClassAccessPolicy + AcademicFacade + UserFacade)', () => {
  let semesterService: SemesterService;
  let subjectService: SubjectService;
  let classService: ClassService;
  let participantService: ParticipantService;
  let academicFacade: AcademicFacade;
  let userStore: ReturnType<typeof createInMemoryUserStore>;
  let academicStore: ReturnType<typeof createInMemoryAcademicStore>;

  let adminActor: AuthenticatedUser;
  let lecturerActor: AuthenticatedUser;
  let otherLecturerActor: AuthenticatedUser;
  let studentActor: AuthenticatedUser;
  let outsiderStudentActor: AuthenticatedUser;

  beforeEach(async () => {
    userStore = createInMemoryUserStore();
    academicStore = createInMemoryAcademicStore(userStore);

    const moduleRef = await Test.createTestingModule({
      providers: [
        SemesterService,
        SubjectService,
        ClassService,
        ParticipantService,
        ClassAccessPolicy,
        AcademicFacade,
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
      ],
    }).compile();

    semesterService = moduleRef.get(SemesterService);
    subjectService = moduleRef.get(SubjectService);
    classService = moduleRef.get(ClassService);
    participantService = moduleRef.get(ParticipantService);
    academicFacade = moduleRef.get(AcademicFacade);

    const admin = await userStore.seedAccount({
      email: 'admin@school.edu.vn',
      fullName: 'Admin',
      role: Role.ADMIN,
    });
    const lecturer = await userStore.seedAccount({
      email: 'lec1@school.edu.vn',
      fullName: 'Lecturer One',
      role: Role.LECTURER,
    });
    const otherLecturer = await userStore.seedAccount({
      email: 'lec2@school.edu.vn',
      fullName: 'Lecturer Two',
      role: Role.LECTURER,
    });
    const student = await userStore.seedAccount({
      email: 'stu1@school.edu.vn',
      fullName: 'Student One',
      role: Role.STUDENT,
    });
    const outsider = await userStore.seedAccount({
      email: 'stu2@school.edu.vn',
      fullName: 'Student Two',
      role: Role.STUDENT,
    });

    adminActor = { id: admin.id, email: admin.email, role: admin.role };
    lecturerActor = {
      id: lecturer.id,
      email: lecturer.email,
      role: lecturer.role,
    };
    otherLecturerActor = {
      id: otherLecturer.id,
      email: otherLecturer.email,
      role: otherLecturer.role,
    };
    studentActor = {
      id: student.id,
      email: student.email,
      role: student.role,
    };
    outsiderStudentActor = {
      id: outsider.id,
      email: outsider.email,
      role: outsider.role,
    };
  });

  const createSampleClass = async () => {
    const semester = await semesterService.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: '2026-09-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
    });
    const subject = await subjectService.create({
      subjectCode: 'SE101',
      name: 'Software Engineering',
    });
    return classService.create({
      classCode: 'SE101-01',
      name: 'SE Group 1',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: lecturerActor.id,
    });
  };

  it('validates subject, semester, and lecturer role through UserFacade when creating a class', async () => {
    const cls = await createSampleClass();
    expect(cls.classCode).toBe('SE101-01');
    expect(cls.lecturerId).toBe(lecturerActor.id);

    await expect(
      classService.create({
        classCode: 'SE101-BAD',
        name: 'Bad Lecturer',
        semesterId: cls.semesterId,
        subjectId: cls.subjectId,
        lecturerId: studentActor.id,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows owning lecturer and admin to manage participants while blocking other lecturers', async () => {
    const cls = await createSampleClass();

    const addedByOwner = await participantService.add(cls.id, lecturerActor, {
      studentId: studentActor.id,
    });
    expect(addedByOwner.studentId).toBe(studentActor.id);

    await expect(
      participantService.add(cls.id, otherLecturerActor, {
        studentId: outsiderStudentActor.id,
      }),
    ).rejects.toThrow(ForbiddenException);

    const addedByAdmin = await participantService.add(cls.id, adminActor, {
      studentId: outsiderStudentActor.id,
    });
    expect(addedByAdmin.studentId).toBe(outsiderStudentActor.id);

    await participantService.remove(
      cls.id,
      lecturerActor,
      outsiderStudentActor.id,
    );
    const list = await participantService.list(cls.id, lecturerActor);
    expect(list).toHaveLength(1);
  });

  it('prevents students from managing participants and rejects duplicate enrollments', async () => {
    const cls = await createSampleClass();
    await participantService.add(cls.id, adminActor, {
      studentId: studentActor.id,
    });

    await expect(
      participantService.add(cls.id, studentActor, {
        studentId: outsiderStudentActor.id,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      participantService.add(cls.id, adminActor, {
        studentId: studentActor.id,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('freezes participant mutations when a class is deactivated or soft-deleted', async () => {
    const cls = await createSampleClass();

    await classService.deactivate(cls.id);
    await expect(
      participantService.add(cls.id, adminActor, {
        studentId: studentActor.id,
      }),
    ).rejects.toThrow(ConflictException);

    const cls2 = await (async () => {
      const sem = await semesterService.create({
        semesterCode: 'HK262',
        name: 'Spring 2027',
        startDate: '2027-01-01T00:00:00.000Z',
        endDate: '2027-05-30T00:00:00.000Z',
      });
      return classService.create({
        classCode: 'SE101-02',
        name: 'SE Group 2',
        semesterId: sem.id,
        subjectId: cls.subjectId,
        lecturerId: lecturerActor.id,
      });
    })();

    await classService.remove(cls2.id, adminActor.id);
    await expect(
      participantService.add(cls2.id, adminActor, {
        studentId: studentActor.id,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces ClassAccessPolicy on assertCanViewClass and getClassmates', async () => {
    const cls = await createSampleClass();
    await participantService.add(cls.id, lecturerActor, {
      studentId: studentActor.id,
    });

    await expect(
      academicFacade.assertCanViewClass(cls.id, studentActor),
    ).resolves.toBeUndefined();
    const classmates = await classService.getClassmates(cls.id, studentActor);
    expect(classmates).toHaveLength(1);

    await expect(
      academicFacade.assertCanViewClass(cls.id, outsiderStudentActor),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      classService.getClassmates(cls.id, outsiderStudentActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('restricts getRoster to admin and owning lecturer while blocking students and other lecturers', async () => {
    const cls = await createSampleClass();
    await participantService.add(cls.id, lecturerActor, {
      studentId: studentActor.id,
    });

    const roster = await classService.getRoster(cls.id, lecturerActor);
    expect(roster).toHaveLength(1);
    expect(roster[0].email).toBe(studentActor.email);

    await expect(
      classService.getRoster(cls.id, studentActor),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      classService.getRoster(cls.id, otherLecturerActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('keeps AcademicFacade class queries consistent with enrollment changes', async () => {
    const cls = await createSampleClass();
    expect(await academicFacade.getClassesByStudent(studentActor.id)).toEqual(
      [],
    );
    expect(
      await academicFacade.getClassesByLecturer(lecturerActor.id),
    ).toHaveLength(1);

    await participantService.add(cls.id, lecturerActor, {
      studentId: studentActor.id,
    });
    expect(
      await academicFacade.getClassesByStudent(studentActor.id),
    ).toHaveLength(1);

    await participantService.remove(cls.id, lecturerActor, studentActor.id);
    expect(await academicFacade.getClassesByStudent(studentActor.id)).toEqual(
      [],
    );
  });
});
