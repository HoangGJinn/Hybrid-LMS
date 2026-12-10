import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Role } from '../../../src/common/enums/role.enum.js';
import type {
  QueryMyClassesDto,
} from '../../../src/modules/academic/dto/query-my-classes.dto.js';
import type { ClassStudent } from '../../../src/modules/academic/entities/class-student.entity.js';
import type { Class } from '../../../src/modules/academic/entities/class.entity.js';
import type { Semester } from '../../../src/modules/academic/entities/semester.entity.js';
import type { Subject } from '../../../src/modules/academic/entities/subject.entity.js';
import type {
  ClassExportFilter,
} from '../../../src/modules/academic/repositories/class.repository.js';
import type { AssignmentSubmission } from '../../../src/modules/assignment/entities/assignment-submission.entity.js';
import type { Assignment } from '../../../src/modules/assignment/entities/assignment.entity.js';
import type {
  AssignmentFields,
  NewAssignment,
} from '../../../src/modules/assignment/repositories/assignment.repository.js';
import type { RefreshToken } from '../../../src/modules/auth/entities/refresh-token.entity.js';
import type { SectionItem } from '../../../src/modules/content/entities/section-item.entity.js';
import type { Section } from '../../../src/modules/content/entities/section.entity.js';
import { ItemType } from '../../../src/modules/content/enums/item-type.enum.js';
import type { ClassAssignmentLink } from '../../../src/modules/content/repositories/assignment-item.repository.js';
import type { ClassExamLink } from '../../../src/modules/content/repositories/exam-item.repository.js';
import type { ItemScope } from '../../../src/modules/content/repositories/item-filters.js';
import type {
  ItemPatch,
  NewItem,
  SectionPatch,
} from '../../../src/modules/content/repositories/section.repository.js';
import type { ExamQuestionOption } from '../../../src/modules/exam/entities/exam-question-option.entity.js';
import type { ExamQuestion } from '../../../src/modules/exam/entities/exam-question.entity.js';
import type { ExamSchedule } from '../../../src/modules/exam/entities/exam-schedule.entity.js';
import type { ExamSession } from '../../../src/modules/exam/entities/exam-session.entity.js';
import type { ExamFormat } from '../../../src/modules/exam/enums/exam-format.enum.js';
import { ExamQuestionType } from '../../../src/modules/exam/enums/exam-question-type.enum.js';
import { ExamSessionStatus } from '../../../src/modules/exam/enums/exam-session-status.enum.js';
import type { SessionAnswerWrite } from '../../../src/modules/exam/repositories/exam-session.repository.js';
import type {
  ExamContent,
  ExamUpdate,
  ExamUpdateResult,
  NewExam,
  NewExamQuestion,
} from '../../../src/modules/exam/repositories/exam.repository.js';
import type { SavedSessionAnswer } from '../../../src/modules/exam/utils/exam-grading.util.js';
import type {
  GradeColumnDef,
  GradeScoreRow,
  GradeStudent,
} from '../../../src/modules/gradebook/types/gradebook.types.js';
import type { CreateUserDto } from '../../../src/modules/user/dto/create-user.dto.js';
import type { Lecturer } from '../../../src/modules/user/entities/lecturer.entity.js';
import type { Student } from '../../../src/modules/user/entities/student.entity.js';
import type { User } from '../../../src/modules/user/entities/user.entity.js';
import { LecturerStatus } from '../../../src/modules/user/enums/lecturer-status.enum.js';
import { StudentStatus } from '../../../src/modules/user/enums/student-status.enum.js';
import type {
  ProvisionedUserData,
  SsoClaimData,
  UserListFilters,
  UserUpdateData,
} from '../../../src/modules/user/repositories/user.repository.js';
import type { UserProfileInfo } from '../../../src/modules/user/types/managed-user-view.type.js';

const createPgUniqueViolation = (detail: string) => ({
  driverError: { code: '23505', detail },
});

/** In-memory User + Student/Lecturer/Admin store matching UserRepository methods. */
export function createInMemoryUserStore() {
  const users = new Map<string, User>();
  const students = new Map<string, Student>();
  const lecturers = new Map<string, Lecturer>();
  let studentSeq = 1;
  let lecturerSeq = 1;

  const nextCode = (prefix: 'SV' | 'GV'): string => {
    const seq = prefix === 'SV' ? studentSeq++ : lecturerSeq++;
    return `${prefix}26${String(seq).padStart(6, '0')}`;
  };

  const attachRelations = () => {
    for (const s of students.values()) {
      const u = users.get(s.userId);
      if (u) s.user = u;
    }
    for (const l of lecturers.values()) {
      const u = users.get(l.userId);
      if (u) l.user = u;
    }
  };

  const seedAccount = async (input: {
    email: string;
    fullName: string;
    role: Role;
    password?: string;
    code?: string;
    isActive?: boolean;
    ssoId?: string | null;
  }): Promise<User> => {
    const now = new Date();
    const id = randomUUID();
    const passwordHash = input.password
      ? await bcrypt.hash(input.password, 4)
      : null;
    const user: User = {
      id,
      email: input.email.toLowerCase(),
      fullName: input.fullName,
      passwordHash,
      ssoId: input.ssoId ?? null,
      ssoProvider: input.ssoId ? 'GOOGLE' : null,
      avatarUrl: null,
      role: input.role,
      isActive: input.isActive ?? true,
      deletedAt: null,
      deletedBy: null,
      lastSeenAt: null,
      createdAt: now,
      updatedAt: now,
    };
    users.set(id, user);

    if (input.role === Role.STUDENT) {
      students.set(id, {
        userId: id,
        user,
        studentCode: input.code ?? nextCode('SV'),
        status: StudentStatus.STUDYING,
      });
    } else if (input.role === Role.LECTURER) {
      lecturers.set(id, {
        userId: id,
        user,
        lecturerCode: input.code ?? nextCode('GV'),
        status: LecturerStatus.WORKING,
      });
    }
    return user;
  };

  const repository = {
    async createUserWithProfile(dto: CreateUserDto): Promise<User> {
      const email = dto.email.toLowerCase();
      for (const u of users.values()) {
        if (u.ssoId && u.ssoId === dto.ssoId) {
          throw createPgUniqueViolation('Key (sso_id) already exists');
        }
        if (u.email === email) {
          throw createPgUniqueViolation('Key (email) already exists');
        }
      }
      const role = dto.role ?? Role.STUDENT;
      const now = new Date();
      const user: User = {
        id: randomUUID(),
        email,
        fullName: dto.fullName,
        passwordHash: null,
        ssoId: dto.ssoId,
        ssoProvider: dto.ssoProvider,
        avatarUrl: dto.avatarUrl ?? null,
        role,
        isActive: true,
        deletedAt: null,
        deletedBy: null,
        lastSeenAt: null,
        createdAt: now,
        updatedAt: now,
      };
      users.set(user.id, user);
      if (role === Role.LECTURER) {
        lecturers.set(user.id, {
          userId: user.id,
          user,
          lecturerCode: nextCode('GV'),
          status: LecturerStatus.WORKING,
        });
      } else if (role === Role.STUDENT) {
        students.set(user.id, {
          userId: user.id,
          user,
          studentCode: nextCode('SV'),
          status: StudentStatus.STUDYING,
        });
      }
      return user;
    },

    async createProvisionedUser(data: ProvisionedUserData): Promise<User> {
      const email = data.email.toLowerCase();
      for (const u of users.values()) {
        if (u.email === email) {
          throw createPgUniqueViolation('Key (email) already exists');
        }
      }
      const now = new Date();
      const user: User = {
        id: randomUUID(),
        email,
        fullName: data.fullName,
        passwordHash: null,
        ssoId: null,
        ssoProvider: null,
        avatarUrl: null,
        role: data.role,
        isActive: true,
        deletedAt: null,
        deletedBy: null,
        lastSeenAt: null,
        createdAt: now,
        updatedAt: now,
      };
      users.set(user.id, user);
      if (data.role === Role.LECTURER) {
        lecturers.set(user.id, {
          userId: user.id,
          user,
          lecturerCode: data.code ?? nextCode('GV'),
          status: LecturerStatus.WORKING,
        });
      } else {
        students.set(user.id, {
          userId: user.id,
          user,
          studentCode: data.code ?? nextCode('SV'),
          status: StudentStatus.STUDYING,
        });
      }
      return user;
    },

    async findProfileCode(userId: string, role?: Role): Promise<string | null> {
      if (role === Role.ADMIN) return null;
      if (role === Role.STUDENT) return students.get(userId)?.studentCode ?? null;
      if (role === Role.LECTURER) return lecturers.get(userId)?.lecturerCode ?? null;
      return (
        students.get(userId)?.studentCode ??
        lecturers.get(userId)?.lecturerCode ??
        null
      );
    },

    async findByEmail(email: string): Promise<User | null> {
      const lower = email.toLowerCase();
      return [...users.values()].find((u) => u.email === lower) ?? null;
    },

    async findBySsoId(ssoId: string): Promise<User | null> {
      return [...users.values()].find((u) => u.ssoId === ssoId) ?? null;
    },

    async findById(id: string): Promise<User | null> {
      return users.get(id) ?? null;
    },

    async findForPasswordAuth(identifier: string): Promise<User | null> {
      const trimmed = identifier.trim();
      if (!trimmed) return null;
      const lower = trimmed.toLowerCase();
      const upper = trimmed.toUpperCase();

      const byEmail = [...users.values()].find(
        (u) => u.email.toLowerCase() === lower,
      );
      if (byEmail) return byEmail;

      const byStudent = [...students.values()].find(
        (s) => s.studentCode === upper,
      );
      if (byStudent) return users.get(byStudent.userId) ?? null;

      const byLecturer = [...lecturers.values()].find(
        (l) => l.lecturerCode === upper,
      );
      if (byLecturer) return users.get(byLecturer.userId) ?? null;

      const byPrefix = [...users.values()].find((u) =>
        u.email.toLowerCase().startsWith(`${lower}@`),
      );
      return byPrefix ?? null;
    },

    async claimSso(id: string, data: SsoClaimData): Promise<User | null> {
      const existing = users.get(id);
      if (!existing || existing.ssoId !== null) return null;
      const updated: User = {
        ...existing,
        ssoId: data.ssoId,
        ssoProvider: data.ssoProvider,
        avatarUrl: data.avatarUrl ?? existing.avatarUrl,
        fullName: data.fullName ?? existing.fullName,
        updatedAt: new Date(),
      };
      users.set(id, updated);
      attachRelations();
      return updated;
    },

    async findPage(filters: UserListFilters): Promise<[User[], number]> {
      let list = [...users.values()];
      if (filters.role) list = list.filter((u) => u.role === filters.role);
      if (filters.isActive !== undefined) {
        list = list.filter((u) => u.isActive === filters.isActive);
      }
      if (filters.isDeleted === true) {
        list = list.filter((u) => u.deletedAt !== null);
      } else if (filters.isDeleted === false) {
        list = list.filter((u) => !u.deletedAt);
      }
      if (filters.hasLoggedIn !== undefined) {
        list = list.filter((u) =>
          filters.hasLoggedIn ? u.ssoId !== null : u.ssoId === null,
        );
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter(
          (u) =>
            u.fullName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q),
        );
      }
      const total = list.length;
      const start = (filters.page - 1) * filters.limit;
      return [list.slice(start, start + filters.limit), total];
    },

    async findProfiles(userIds: string[]): Promise<Map<string, UserProfileInfo>> {
      const map = new Map<string, UserProfileInfo>();
      for (const id of userIds) {
        const stu = students.get(id);
        if (stu) map.set(id, { code: stu.studentCode, status: stu.status });
        const lec = lecturers.get(id);
        if (lec) map.set(id, { code: lec.lecturerCode, status: lec.status });
      }
      return map;
    },

    async findProfile(userId: string): Promise<UserProfileInfo | null> {
      return (await this.findProfiles([userId])).get(userId) ?? null;
    },

    async updateUserAndProfile(user: User, data: UserUpdateData): Promise<User> {
      const existing = users.get(user.id) ?? user;
      const updated: User = {
        ...existing,
        fullName: data.fullName ?? existing.fullName,
        email: data.email ?? existing.email,
        updatedAt: new Date(),
      };
      users.set(user.id, updated);
      if (user.role === Role.LECTURER && data.lecturerStatus !== undefined) {
        const lec = lecturers.get(user.id);
        if (lec) lec.status = data.lecturerStatus;
      }
      if (user.role === Role.STUDENT && data.studentStatus !== undefined) {
        const stu = students.get(user.id);
        if (stu) stu.status = data.studentStatus;
      }
      attachRelations();
      return updated;
    },

    async setActive(id: string, isActive: boolean): Promise<User> {
      const existing = users.get(id);
      if (!existing) throw new Error(`User ${id} not found`);
      const updated: User = { ...existing, isActive, updatedAt: new Date() };
      users.set(id, updated);
      attachRelations();
      return updated;
    },

    async softDelete(id: string, deletedBy: string | null = null): Promise<User> {
      const existing = users.get(id);
      if (!existing) throw new Error(`User ${id} not found`);
      const updated: User = {
        ...existing,
        isActive: false,
        deletedAt: new Date(),
        deletedBy,
        updatedAt: new Date(),
      };
      users.set(id, updated);
      attachRelations();
      return updated;
    },

    async findStudentsByIds(userIds: string[]): Promise<Student[]> {
      attachRelations();
      return userIds
        .map((id) => students.get(id))
        .filter((s): s is Student => Boolean(s));
    },

    async findStudentsByCodes(codes: string[]): Promise<Student[]> {
      attachRelations();
      const set = new Set(codes);
      return [...students.values()].filter((s) => set.has(s.studentCode));
    },

    async findStudentsByEmails(emails: string[]): Promise<Student[]> {
      attachRelations();
      const set = new Set(emails.map((e) => e.toLowerCase()));
      return [...students.values()].filter((s) => set.has(s.user.email));
    },

    async findLecturersByIds(userIds: string[]): Promise<Lecturer[]> {
      attachRelations();
      return userIds
        .map((id) => lecturers.get(id))
        .filter((l): l is Lecturer => Boolean(l));
    },

    async findAllLecturers(): Promise<Lecturer[]> {
      attachRelations();
      return [...lecturers.values()].sort((a, b) =>
        a.lecturerCode.localeCompare(b.lecturerCode),
      );
    },

    async findLecturersByCodes(codes: string[]): Promise<Lecturer[]> {
      attachRelations();
      const set = new Set(codes);
      return [...lecturers.values()].filter((l) => set.has(l.lecturerCode));
    },

    async findLecturersByEmails(emails: string[]): Promise<Lecturer[]> {
      attachRelations();
      const set = new Set(emails.map((e) => e.toLowerCase()));
      return [...lecturers.values()].filter((l) => set.has(l.user.email));
    },

    async searchEnrollableStudents(
      search: string | undefined,
      limit: number,
    ): Promise<Student[]> {
      attachRelations();
      let list = [...students.values()].filter(
        (s) => s.user.isActive && s.status === StudentStatus.STUDYING,
      );
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(
          (s) =>
            s.user.fullName.toLowerCase().includes(q) ||
            s.user.email.toLowerCase().includes(q) ||
            s.studentCode.toLowerCase().includes(q),
        );
      }
      return list.slice(0, limit);
    },

    async findByRole(role?: Role): Promise<User[]> {
      return [...users.values()].filter(
        (u) => u.isActive && (!role || u.role === role),
      );
    },
  };

  return { users, students, lecturers, seedAccount, repository };
}

/** In-memory TypeORM Repository<RefreshToken> mock for RefreshTokenService. */
export function createInMemoryRefreshTokenRepository() {
  const tokens: RefreshToken[] = [];

  const matchesWhere = (
    token: RefreshToken,
    where: Record<string, unknown>,
  ): boolean => {
    for (const [key, val] of Object.entries(where)) {
      const current = token[key as keyof RefreshToken];
      if (
        val !== null &&
        typeof val === 'object' &&
        '_type' in val &&
        (val as { _type: string })._type === 'isNull'
      ) {
        if (current !== null && current !== undefined) return false;
      } else if (current !== val) {
        return false;
      }
    }
    return true;
  };

  return {
    tokens,
    create(data: Partial<RefreshToken>): RefreshToken {
      return {
        id: data.id ?? randomUUID(),
        userId: data.userId ?? '',
        familyId: data.familyId ?? randomUUID(),
        tokenHash: data.tokenHash ?? '',
        expiresAt: data.expiresAt ?? new Date(),
        revokedAt: data.revokedAt ?? null,
        createdAt: data.createdAt ?? new Date(),
      } as RefreshToken;
    },
    async save(entity: RefreshToken): Promise<RefreshToken> {
      const idx = tokens.findIndex((t) => t.id === entity.id);
      if (idx >= 0) tokens[idx] = entity;
      else tokens.push(entity);
      return entity;
    },
    async findOneBy(
      where: Record<string, unknown>,
    ): Promise<RefreshToken | null> {
      return tokens.find((t) => matchesWhere(t, where)) ?? null;
    },
    async update(
      where: Record<string, unknown>,
      patch: Partial<RefreshToken>,
    ): Promise<{ affected: number }> {
      let affected = 0;
      for (const token of tokens) {
        if (matchesWhere(token, where)) {
          Object.assign(token, patch);
          affected++;
        }
      }
      return { affected };
    },
  };
}

/** Shared in-memory Academic repositories (Semester, Subject, Class, ClassStudent). */
export function createInMemoryAcademicStore(
  userStore: ReturnType<typeof createInMemoryUserStore>,
) {
  const semesters = new Map<string, Semester>();
  const subjects = new Map<string, Subject>();
  const classes = new Map<string, Class>();
  const enrollments: ClassStudent[] = [];

  const hydrateClass = (cls: Class): Class => {
    const subject = subjects.get(cls.subjectId);
    const semester = semesters.get(cls.semesterId);
    const lecturer = userStore.lecturers.get(cls.lecturerId);
    if (lecturer) {
      const lecUser = userStore.users.get(lecturer.userId);
      if (lecUser) lecturer.user = lecUser;
    }
    return {
      ...cls,
      subject: subject as Subject,
      semester: semester as Semester,
      lecturer: lecturer as Lecturer,
    };
  };

  const semesterRepo = {
    async create(data: Partial<Semester>): Promise<Semester> {
      const entity: Semester = {
        id: randomUUID(),
        semesterCode: data.semesterCode ?? '',
        name: data.name ?? '',
        startDate: data.startDate ?? new Date(),
        endDate: data.endDate ?? new Date(),
      };
      semesters.set(entity.id, entity);
      return entity;
    },
    async findExistingCodes(codes: string[]): Promise<Set<string>> {
      const set = new Set(codes.map((c) => c.toLowerCase()));
      return new Set(
        [...semesters.values()]
          .filter((s) => set.has(s.semesterCode.toLowerCase()))
          .map((s) => s.semesterCode.toLowerCase()),
      );
    },
    async createMany(data: Partial<Semester>[]): Promise<void> {
      for (const d of data) await this.create(d);
    },
    async findAll(): Promise<Semester[]> {
      return [...semesters.values()];
    },
    async findById(id: string): Promise<Semester | null> {
      return semesters.get(id) ?? null;
    },
    async findActive(now: Date = new Date()): Promise<Semester | null> {
      return (
        [...semesters.values()].find(
          (s) => s.startDate <= now && s.endDate >= now,
        ) ?? null
      );
    },
    async findByCode(code: string): Promise<Semester | null> {
      return (
        [...semesters.values()].find((s) => s.semesterCode === code) ?? null
      );
    },
    async update(id: string, patch: Partial<Semester>): Promise<void> {
      const existing = semesters.get(id);
      if (existing) semesters.set(id, { ...existing, ...patch });
    },
    async delete(id: string): Promise<void> {
      semesters.delete(id);
    },
  };

  const subjectRepo = {
    async create(data: Partial<Subject>): Promise<Subject> {
      const entity: Subject = {
        id: randomUUID(),
        subjectCode: data.subjectCode ?? '',
        name: data.name ?? '',
        description: data.description ?? null,
      };
      subjects.set(entity.id, entity);
      return entity;
    },
    async findExistingCodes(codes: string[]): Promise<Set<string>> {
      const set = new Set(codes.map((c) => c.toLowerCase()));
      return new Set(
        [...subjects.values()]
          .filter((s) => set.has(s.subjectCode.toLowerCase()))
          .map((s) => s.subjectCode.toLowerCase()),
      );
    },
    async createMany(data: Partial<Subject>[]): Promise<void> {
      for (const d of data) await this.create(d);
    },
    async findAll(): Promise<Subject[]> {
      return [...subjects.values()];
    },
    async findById(id: string): Promise<Subject | null> {
      return subjects.get(id) ?? null;
    },
    async findByCode(code: string): Promise<Subject | null> {
      return (
        [...subjects.values()].find((s) => s.subjectCode === code) ?? null
      );
    },
    async update(id: string, patch: Partial<Subject>): Promise<void> {
      const existing = subjects.get(id);
      if (existing) subjects.set(id, { ...existing, ...patch });
    },
    async delete(id: string): Promise<void> {
      subjects.delete(id);
    },
  };

  const classRepo = {
    async create(data: Partial<Class>): Promise<Class> {
      const entity: Class = {
        id: randomUUID(),
        classCode: data.classCode ?? '',
        name: data.name ?? '',
        subjectId: data.subjectId ?? '',
        semesterId: data.semesterId ?? '',
        lecturerId: data.lecturerId ?? '',
        isActive: data.isActive ?? true,
        endedAt: data.endedAt ?? null,
        deletedAt: data.deletedAt ?? null,
        deletedBy: data.deletedBy ?? null,
      } as Class;
      classes.set(entity.id, entity);
      return hydrateClass(entity);
    },
    async findAll(filter?: {
      isActive?: boolean;
      isDeleted?: boolean;
      semesterId?: string;
      subjectId?: string;
      search?: string;
    }): Promise<Class[]> {
      let list = [...classes.values()].map(hydrateClass);
      if (filter?.isActive !== undefined) {
        list = list.filter((c) => c.isActive === filter.isActive);
      }
      if (filter?.isDeleted === true) {
        list = list.filter((c) => Boolean(c.deletedAt));
      } else if (filter?.isDeleted === false) {
        list = list.filter((c) => !c.deletedAt);
      }
      if (filter?.semesterId) {
        list = list.filter((c) => c.semesterId === filter.semesterId);
      }
      if (filter?.subjectId) {
        list = list.filter((c) => c.subjectId === filter.subjectId);
      }
      if (filter?.search) {
        const q = filter.search.toLowerCase();
        list = list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.classCode.toLowerCase().includes(q),
        );
      }
      return list;
    },
    async findById(id: string): Promise<Class | null> {
      const cls = classes.get(id);
      return cls ? hydrateClass(cls) : null;
    },
    async findByCode(classCode: string): Promise<Class | null> {
      return (
        [...classes.values()].find((c) => c.classCode === classCode) ?? null
      );
    },
    async findExistingCodes(codes: string[]): Promise<Set<string>> {
      const set = new Set(codes.map((c) => c.toLowerCase()));
      return new Set(
        [...classes.values()]
          .filter((c) => set.has(c.classCode.toLowerCase()))
          .map((c) => c.classCode.toLowerCase()),
      );
    },
    async createMany(data: Partial<Class>[]): Promise<void> {
      for (const d of data) await this.create(d);
    },
    async findByLecturerId(lecturerId: string): Promise<Class[]> {
      return [...classes.values()]
        .filter((c) => c.lecturerId === lecturerId && c.isActive && !c.deletedAt)
        .map(hydrateClass);
    },
    async findByStudentId(studentId: string): Promise<Class[]> {
      const ids = new Set(
        enrollments
          .filter((e) => e.studentId === studentId)
          .map((e) => e.classId),
      );
      return [...classes.values()]
        .filter((c) => ids.has(c.id) && c.isActive && !c.deletedAt)
        .map(hydrateClass);
    },
    async findAllByLecturerId(lecturerId: string): Promise<Class[]> {
      return [...classes.values()]
        .filter((c) => c.lecturerId === lecturerId)
        .map(hydrateClass);
    },
    async findEnrollmentsByStudentId(
      studentId: string,
    ): Promise<ClassStudent[]> {
      return enrollments
        .filter((e) => e.studentId === studentId)
        .map((e) => ({
          ...e,
          class: hydrateClass(classes.get(e.classId) as Class),
        }));
    },
    async findMyClasses(
      userId: string,
      role: Role,
      query: QueryMyClassesDto,
    ): Promise<[Class[], number]> {
      let list =
        role === Role.STUDENT
          ? await this.findByStudentId(userId)
          : role === Role.LECTURER
            ? await this.findByLecturerId(userId)
            : [...classes.values()].filter((c) => !c.deletedAt).map(hydrateClass);
      if (query.search?.trim()) {
        const q = query.search.trim().toLowerCase();
        list = list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.classCode.toLowerCase().includes(q),
        );
      }
      const total = list.length;
      const page = query.page ?? 1;
      const limit = query.limit ?? 12;
      const start = (page - 1) * limit;
      return [list.slice(start, start + limit), total];
    },
    async countForExport(filter: ClassExportFilter): Promise<number> {
      return (await this.findForExport(filter, 1000)).length;
    },
    async findForExport(
      filter: ClassExportFilter,
      limit: number,
    ): Promise<Class[]> {
      return (await this.findAll({ isDeleted: false, ...filter })).slice(
        0,
        limit,
      );
    },
    async findEnrollmentsByClassIds(
      classIds: string[],
    ): Promise<ClassStudent[]> {
      const set = new Set(classIds);
      return enrollments
        .filter((e) => set.has(e.classId))
        .map((e) => {
          const stu = userStore.students.get(e.studentId) as Student;
          const u = userStore.users.get(e.studentId);
          if (stu && u) stu.user = u;
          return { ...e, student: stu };
        });
    },
    async countStudents(classId: string): Promise<number> {
      return enrollments.filter((e) => e.classId === classId).length;
    },
    async countStudentsBatch(
      classIds: string[],
    ): Promise<Map<string, number>> {
      const map = new Map<string, number>();
      for (const id of classIds) {
        map.set(id, enrollments.filter((e) => e.classId === id).length);
      }
      return map;
    },
    async update(id: string, patch: Partial<Class>): Promise<void> {
      const existing = classes.get(id);
      if (existing) classes.set(id, { ...existing, ...patch });
    },
    async delete(id: string): Promise<void> {
      classes.delete(id);
    },
  };

  const classStudentRepo = {
    async findByClass(
      classId: string,
      search?: string,
    ): Promise<ClassStudent[]> {
      let rows = enrollments
        .filter((e) => e.classId === classId)
        .map((e) => {
          const stu = userStore.students.get(e.studentId) as Student;
          const u = userStore.users.get(e.studentId);
          if (stu && u) stu.user = u;
          return { ...e, student: stu };
        });
      if (search) {
        const q = search.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.student.user.fullName.toLowerCase().includes(q) ||
            r.student.user.email.toLowerCase().includes(q) ||
            r.student.studentCode.toLowerCase().includes(q),
        );
      }
      return rows.sort((a, b) =>
        a.student.studentCode.localeCompare(b.student.studentCode),
      );
    },
    async findOne(
      classId: string,
      studentId: string,
    ): Promise<ClassStudent | null> {
      const found = enrollments.find(
        (e) => e.classId === classId && e.studentId === studentId,
      );
      if (!found) return null;
      const stu = userStore.students.get(studentId) as Student;
      const u = userStore.users.get(studentId);
      if (stu && u) stu.user = u;
      return { ...found, student: stu };
    },
    async exists(classId: string, studentId: string): Promise<boolean> {
      return enrollments.some(
        (e) => e.classId === classId && e.studentId === studentId,
      );
    },
    async findStudentIds(classId: string): Promise<Set<string>> {
      return new Set(
        enrollments
          .filter((e) => e.classId === classId)
          .map((e) => e.studentId),
      );
    },
    async add(classId: string, studentId: string): Promise<void> {
      if (await this.exists(classId, studentId)) {
        throw createPgUniqueViolation(
          'Key (class_id, student_id) already exists',
        );
      }
      enrollments.push({
        classId,
        studentId,
        joinedAt: new Date(),
      } as ClassStudent);
    },
    async addMany(classId: string, studentIds: string[]): Promise<void> {
      for (const sid of studentIds) {
        if (!(await this.exists(classId, sid))) {
          enrollments.push({
            classId,
            studentId: sid,
            joinedAt: new Date(),
          } as ClassStudent);
        }
      }
    },
    async remove(classId: string, studentId: string): Promise<boolean> {
      const idx = enrollments.findIndex(
        (e) => e.classId === classId && e.studentId === studentId,
      );
      if (idx < 0) return false;
      enrollments.splice(idx, 1);
      return true;
    },
    async removeMany(classId: string, studentIds: string[]): Promise<number> {
      const set = new Set(studentIds);
      let count = 0;
      for (let i = enrollments.length - 1; i >= 0; i--) {
        if (
          enrollments[i].classId === classId &&
          set.has(enrollments[i].studentId)
        ) {
          enrollments.splice(i, 1);
          count++;
        }
      }
      return count;
    },
  };

  return {
    semesters,
    subjects,
    classes,
    enrollments,
    semesterRepo,
    subjectRepo,
    classRepo,
    classStudentRepo,
  };
}

/** Shared in-memory Content repositories (Section, SectionItem, ItemCompletion). */
export function createInMemoryContentStore(
  findClassExams?: (classId: string, examIds: string[]) => string[],
) {
  const sections = new Map<string, Section>();
  const items = new Map<string, SectionItem>();
  const completions = new Set<string>(); // `${studentId}:${itemId}`

  const isLiveItem = (item: SectionItem, scope: ItemScope = {}): boolean => {
    if (item.deletedAt) return false;
    const section = sections.get(item.sectionId);
    if (!section) return false;
    if (scope.visibleOnly) {
      return Boolean(item.isVisible && section.isVisible);
    }
    return true;
  };

  const sectionRepo = {
    async findByClassId(classId: string): Promise<Section[]> {
      return [...sections.values()]
        .filter((s) => s.classId === classId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
    },
    async findItemsBySectionIds(sectionIds: string[]): Promise<SectionItem[]> {
      const set = new Set(sectionIds);
      return [...items.values()]
        .filter((i) => set.has(i.sectionId) && !i.deletedAt)
        .sort((a, b) => a.orderIndex - b.orderIndex);
    },
    async findIdsOwnedByOtherClasses(
      classId: string,
      sectionIds: string[],
      itemIds: string[],
    ): Promise<string[]> {
      const out: string[] = [];
      for (const sid of sectionIds) {
        const s = sections.get(sid);
        if (s && s.classId !== classId) out.push(sid);
      }
      for (const iid of itemIds) {
        const it = items.get(iid);
        const s = it ? sections.get(it.sectionId) : undefined;
        if (s && s.classId !== classId) out.push(iid);
      }
      return out;
    },
    async createAtEnd(classId: string, title: string): Promise<Section> {
      const existing = [...sections.values()].filter(
        (s) => s.classId === classId,
      );
      const maxOrder = existing.reduce(
        (max, s) => Math.max(max, s.orderIndex),
        0,
      );
      const section: Section = {
        id: randomUUID(),
        classId,
        title,
        description: null,
        orderIndex: maxOrder + 1,
        isVisible: true,
        items: [],
      } as Section;
      sections.set(section.id, section);
      return section;
    },
    async findSection(
      classId: string,
      sectionId: string,
    ): Promise<Section | null> {
      const s = sections.get(sectionId);
      return s && s.classId === classId ? s : null;
    },
    async findItem(
      sectionId: string,
      itemId: string,
    ): Promise<SectionItem | null> {
      const item = items.get(itemId);
      return item && item.sectionId === sectionId && !item.deletedAt
        ? item
        : null;
    },
    async itemExists(itemId: string): Promise<boolean> {
      return items.has(itemId);
    },
    async updateSection(
      sectionId: string,
      patch: SectionPatch,
    ): Promise<void> {
      const existing = sections.get(sectionId);
      if (!existing) return;
      sections.set(sectionId, { ...existing, ...patch });
    },
    async deleteSection(sectionId: string): Promise<void> {
      sections.delete(sectionId);
      for (const [id, item] of items.entries()) {
        if (item.sectionId === sectionId) items.delete(id);
      }
    },
    async countLinkedItems(sectionId: string): Promise<number> {
      return [...items.values()].filter(
        (i) => i.sectionId === sectionId && i.itemType !== ItemType.VIDEO,
      ).length;
    },
    async setSectionOrder(
      classId: string,
      orderedIds: string[],
    ): Promise<void> {
      orderedIds.forEach((id, index) => {
        const s = sections.get(id);
        if (s && s.classId === classId) {
          sections.set(id, { ...s, orderIndex: index + 1 });
        }
      });
    },
    async createItemAtEnd(
      sectionId: string,
      item: NewItem,
    ): Promise<SectionItem> {
      const existing = [...items.values()].filter(
        (i) => i.sectionId === sectionId,
      );
      const maxOrder = existing.reduce(
        (max, i) => Math.max(max, i.orderIndex),
        0,
      );
      const created: SectionItem = {
        id: item.id,
        sectionId,
        itemType: item.itemType,
        title: item.title,
        externalUrl: item.externalUrl,
        orderIndex: maxOrder + 1,
        documentId: item.documentId,
        assignmentId: item.assignmentId,
        examId: item.examId,
        isVisible: item.isVisible ?? true,
        deletedAt: null,
        deletedBy: null,
      } as SectionItem;
      items.set(created.id, created);
      return created;
    },
    async updateItem(itemId: string, patch: ItemPatch): Promise<void> {
      const existing = items.get(itemId);
      if (existing) items.set(itemId, { ...existing, ...patch });
    },
    async deleteItem(itemId: string): Promise<void> {
      items.delete(itemId);
    },
    async setItemOrder(sectionId: string, orderedIds: string[]): Promise<void> {
      orderedIds.forEach((id, index) => {
        const it = items.get(id);
        if (it && it.sectionId === sectionId) {
          items.set(id, { ...it, orderIndex: index + 1 });
        }
      });
    },
    async findCompletedItemIds(
      studentId: string,
      itemIds: string[],
    ): Promise<Set<string>> {
      return new Set(
        itemIds.filter((id) => completions.has(`${studentId}:${id}`)),
      );
    },
    async findItemInClass(
      classId: string,
      itemId: string,
    ): Promise<SectionItem | null> {
      const item = items.get(itemId);
      if (!item || item.deletedAt) return null;
      const section = sections.get(item.sectionId);
      if (!section || section.classId !== classId) return null;
      return { ...item, section };
    },
    async markCompleted(studentId: string, itemId: string): Promise<void> {
      completions.add(`${studentId}:${itemId}`);
    },
    async unmarkCompleted(studentId: string, itemId: string): Promise<void> {
      completions.delete(`${studentId}:${itemId}`);
    },
  };

  const assignmentItemRepo = {
    async existsInClass(
      classId: string,
      assignmentId: string,
      scope: ItemScope = {},
    ): Promise<boolean> {
      return [...items.values()].some((item) => {
        const section = sections.get(item.sectionId);
        return (
          section?.classId === classId &&
          item.itemType === ItemType.ASSIGNMENT &&
          item.assignmentId === assignmentId &&
          isLiveItem(item, scope)
        );
      });
    },
    async findByClasses(
      classIds: string[],
      scope: ItemScope = {},
    ): Promise<ClassAssignmentLink[]> {
      const classSet = new Set(classIds);
      const seen = new Set<string>();
      const out: ClassAssignmentLink[] = [];
      for (const item of items.values()) {
        const section = sections.get(item.sectionId);
        if (
          section &&
          classSet.has(section.classId) &&
          item.itemType === ItemType.ASSIGNMENT &&
          item.assignmentId &&
          isLiveItem(item, scope)
        ) {
          const key = `${section.classId}:${item.assignmentId}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({
              assignmentId: item.assignmentId,
              classId: section.classId,
            });
          }
        }
      }
      return out;
    },
    async appendToSection(
      classId: string,
      sectionId: string,
      assignmentId: string,
      title: string,
    ): Promise<boolean> {
      const section = sections.get(sectionId);
      if (!section || section.classId !== classId) return false;
      await sectionRepo.createItemAtEnd(sectionId, {
        id: randomUUID(),
        itemType: ItemType.ASSIGNMENT,
        title,
        externalUrl: null,
        documentId: null,
        assignmentId,
        examId: null,
        isVisible: false,
      });
      return true;
    },
    async deleteItemsByAssignment(
      classId: string,
      assignmentId: string,
      deletedBy: string | null = null,
    ): Promise<number> {
      let affected = 0;
      for (const [id, item] of items.entries()) {
        const section = sections.get(item.sectionId);
        if (
          section?.classId === classId &&
          item.assignmentId === assignmentId &&
          !item.deletedAt
        ) {
          items.set(id, { ...item, deletedAt: new Date(), deletedBy });
          affected++;
        }
      }
      return affected;
    },
    async isAssignmentReferenced(assignmentId: string): Promise<boolean> {
      return [...items.values()].some((i) => i.assignmentId === assignmentId);
    },
    async findReferencedIds(assignmentIds: string[]): Promise<Set<string>> {
      const set = new Set(assignmentIds);
      return new Set(
        [...items.values()]
          .map((i) => i.assignmentId)
          .filter((id): id is string => Boolean(id && set.has(id))),
      );
    },
    async purgeDeletedBefore(cutoff: Date): Promise<string[]> {
      const removed: string[] = [];
      for (const [id, item] of items.entries()) {
        if (
          item.itemType === ItemType.ASSIGNMENT &&
          item.deletedAt &&
          item.deletedAt < cutoff
        ) {
          if (item.assignmentId) removed.push(item.assignmentId);
          items.delete(id);
        }
      }
      return [...new Set(removed)];
    },
  };

  const examItemRepo = {
    async existsInClass(
      classId: string,
      examId: string,
      scope: ItemScope = {},
    ): Promise<boolean> {
      return [...items.values()].some((item) => {
        const section = sections.get(item.sectionId);
        return (
          section?.classId === classId &&
          item.itemType === ItemType.EXAM &&
          item.examId === examId &&
          isLiveItem(item, scope)
        );
      });
    },
    async findByClasses(
      classIds: string[],
      scope: ItemScope = {},
    ): Promise<ClassExamLink[]> {
      const classSet = new Set(classIds);
      const seen = new Set<string>();
      const out: ClassExamLink[] = [];
      for (const item of items.values()) {
        const section = sections.get(item.sectionId);
        if (
          section &&
          classSet.has(section.classId) &&
          item.itemType === ItemType.EXAM &&
          item.examId &&
          isLiveItem(item, scope)
        ) {
          const key = `${section.classId}:${item.examId}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ examId: item.examId, classId: section.classId });
          }
        }
      }
      return out;
    },
    async deleteItemsByExam(
      classId: string,
      examId: string,
      deletedBy: string | null = null,
    ): Promise<number> {
      let affected = 0;
      for (const [id, item] of items.entries()) {
        const section = sections.get(item.sectionId);
        if (
          section?.classId === classId &&
          item.examId === examId &&
          !item.deletedAt
        ) {
          items.set(id, { ...item, deletedAt: new Date(), deletedBy });
          affected++;
        }
      }
      return affected;
    },
    async isExamReferenced(examId: string): Promise<boolean> {
      return [...items.values()].some((i) => i.examId === examId);
    },
    async findExamIdsOfClass(
      classId: string,
      examIds: string[],
    ): Promise<string[]> {
      return findClassExams ? findClassExams(classId, examIds) : examIds;
    },
  };

  const documentItemRepo = {
    async findDocumentIdsByClassId(): Promise<string[]> {
      return [];
    },
    async findItemIdsByDocument(): Promise<string[]> {
      return [];
    },
    async findCompletedDocumentIds(): Promise<string[]> {
      return [];
    },
    async markItemsCompleted(): Promise<void> {},
    async deleteItemsByDocument(): Promise<number> {
      return 0;
    },
    async isDocumentReferenced(): Promise<boolean> {
      return false;
    },
  };

  return {
    sections,
    items,
    completions,
    sectionRepo,
    assignmentItemRepo,
    examItemRepo,
    documentItemRepo,
  };
}

/** Shared in-memory Assignment & Submission repositories. */
export function createInMemoryAssignmentStore(
  userStore: ReturnType<typeof createInMemoryUserStore>,
) {
  const assignments = new Map<string, Assignment>();
  const assignmentFiles = new Map<string, string[]>();
  const submissions = new Map<string, AssignmentSubmission>();
  const submissionFiles = new Map<string, string[]>();

  const hydrateSubmission = (
    sub: AssignmentSubmission,
  ): AssignmentSubmission => {
    const stu = userStore.students.get(sub.submittedBy);
    const u = userStore.users.get(sub.submittedBy);
    if (stu && u) stu.user = u;
    return { ...sub, student: stu as Student };
  };

  const assignmentRepo = {
    async create(input: NewAssignment, fileIds: string[]): Promise<Assignment> {
      const now = new Date();
      const entity: Assignment = {
        id: randomUUID(),
        title: input.title,
        instruction: input.instruction,
        openAt: input.openAt,
        endAt: input.endAt,
        submissionType: input.submissionType,
        acceptedExtensions: [...input.acceptedExtensions],
        submissionNote: input.submissionNote,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
      } as Assignment;
      assignments.set(entity.id, entity);
      assignmentFiles.set(entity.id, [...fileIds]);
      return entity;
    },
    async update(
      id: string,
      input: AssignmentFields,
      removedFileIds: string[],
      addedFileIds: string[],
    ): Promise<Assignment | null> {
      const existing = assignments.get(id);
      if (!existing) return null;
      const updated: Assignment = {
        ...existing,
        ...input,
        acceptedExtensions: [...input.acceptedExtensions],
        updatedAt: new Date(),
      };
      assignments.set(id, updated);
      const removedSet = new Set(removedFileIds);
      const nextFiles = (assignmentFiles.get(id) ?? [])
        .filter((fid) => !removedSet.has(fid))
        .concat(addedFileIds);
      assignmentFiles.set(id, nextFiles);
      return updated;
    },
    async findById(id: string): Promise<Assignment | null> {
      return assignments.get(id) ?? null;
    },
    async findByIds(ids: string[]): Promise<Assignment[]> {
      return ids
        .map((id) => assignments.get(id))
        .filter((a): a is Assignment => Boolean(a));
    },
    async findCreatedBefore(): Promise<Assignment[]> {
      return [];
    },
    async findFileIds(assignmentId: string): Promise<string[]> {
      return [...(assignmentFiles.get(assignmentId) ?? [])];
    },
    async deleteById(id: string): Promise<void> {
      assignments.delete(id);
      assignmentFiles.delete(id);
    },
    async findSchedulesByIds(ids: string[]): Promise<Assignment[]> {
      return ids
        .map((id) => assignments.get(id))
        .filter((a): a is Assignment => Boolean(a));
    },
  };

  const submissionRepo = {
    async findByStudent(
      assignmentId: string,
      studentId: string,
    ): Promise<AssignmentSubmission | null> {
      return (
        [...submissions.values()].find(
          (s) => s.assignmentId === assignmentId && s.submittedBy === studentId,
        ) ?? null
      );
    },
    async findById(id: string): Promise<AssignmentSubmission | null> {
      const sub = submissions.get(id);
      return sub ? hydrateSubmission(sub) : null;
    },
    async findAllByAssignment(
      assignmentId: string,
    ): Promise<AssignmentSubmission[]> {
      return [...submissions.values()]
        .filter((s) => s.assignmentId === assignmentId)
        .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
        .map(hydrateSubmission);
    },
    async findByAssignments(
      assignmentIds: string[],
    ): Promise<AssignmentSubmission[]> {
      const set = new Set(assignmentIds);
      return [...submissions.values()]
        .filter((s) => set.has(s.assignmentId))
        .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
        .map(hydrateSubmission);
    },
    async findByStudentInAssignments(
      studentId: string,
      assignmentIds: string[],
    ): Promise<AssignmentSubmission[]> {
      const set = new Set(assignmentIds);
      return [...submissions.values()]
        .filter((s) => s.submittedBy === studentId && set.has(s.assignmentId))
        .map(hydrateSubmission);
    },
    async count(assignmentId: string): Promise<number> {
      return [...submissions.values()].filter(
        (s) => s.assignmentId === assignmentId,
      ).length;
    },
    async findFileIds(submissionId: string): Promise<string[]> {
      return [...(submissionFiles.get(submissionId) ?? [])];
    },
    async findFileIdsBySubmissions(
      submissionIds: string[],
    ): Promise<Map<string, string[]>> {
      const map = new Map<string, string[]>();
      for (const sid of submissionIds) {
        map.set(sid, [...(submissionFiles.get(sid) ?? [])]);
      }
      return map;
    },
    async save(
      assignmentId: string,
      studentId: string,
      fileIds: string[],
      answerText: string | null,
      submittedAt: Date,
    ): Promise<AssignmentSubmission> {
      const existing = await this.findByStudent(assignmentId, studentId);
      const sub: AssignmentSubmission = existing
        ? { ...existing, submittedAt, answerText }
        : ({
            id: randomUUID(),
            assignmentId,
            submittedBy: studentId,
            submittedAt,
            score: null,
            comment: null,
            gradedAt: null,
            gradedNotified: false,
            answerText,
          } as AssignmentSubmission);
      submissions.set(sub.id, sub);
      submissionFiles.set(sub.id, [...fileIds]);
      return sub;
    },
    async saveGrade(
      id: string,
      score: number,
      comment: string | null,
      gradedAt: Date,
    ): Promise<void> {
      const existing = submissions.get(id);
      if (existing) {
        submissions.set(id, {
          ...existing,
          score,
          comment,
          gradedAt,
          gradedNotified: false,
        });
      }
    },
  };

  return {
    assignments,
    submissions,
    assignmentRepo,
    submissionRepo,
  };
}

/** Shared in-memory Exam & ExamSession repositories. */
export function createInMemoryExamStore() {
  const exams = new Map<string, ExamSchedule>();
  const questions = new Map<string, ExamQuestion[]>();
  const options = new Map<string, ExamQuestionOption[]>();
  const sessions = new Map<string, ExamSession>();
  const answers = new Map<string, Map<string, SavedSessionAnswer>>();
  const sessionFiles = new Map<string, string[]>();

  const writeQuestions = (
    examId: string,
    inputQuestions: readonly NewExamQuestion[],
  ) => {
    const qRows: ExamQuestion[] = [];
    for (const [index, q] of inputQuestions.entries()) {
      const qId = randomUUID();
      const type = q.type ?? ExamQuestionType.MULTIPLE_CHOICE;
      const correctCount =
        q.correctCount ??
        (type === ExamQuestionType.FILL_IN_THE_BLANK
          ? q.options.length || 1
          : q.options.filter((o) => o.isCorrect).length || 1);
      const qEntity: ExamQuestion = {
        id: qId,
        examId,
        type,
        content: q.content,
        correctCount,
        orderIndex: index,
      } as ExamQuestion;
      qRows.push(qEntity);

      const isFib = type === ExamQuestionType.FILL_IN_THE_BLANK;
      const optRows: ExamQuestionOption[] = q.options.map((opt, optIdx) => ({
        id: randomUUID(),
        questionId: qId,
        content: opt.content,
        isCorrect: isFib ? true : opt.isCorrect,
        orderIndex: optIdx,
      })) as ExamQuestionOption[];
      options.set(qId, optRows);
    }
    questions.set(examId, qRows);
  };

  const examRepo = {
    async create(input: NewExam): Promise<ExamSchedule> {
      const exam: ExamSchedule = {
        id: randomUUID(),
        classId: input.classId,
        examName: input.examName,
        startTime: input.startTime,
        endTime: input.endTime,
        durationMinutes: input.durationMinutes,
        format: input.format,
        fileQuestionId: input.fileQuestionId,
        maxAttempts: input.maxAttempts,
        showResults: input.showResults,
        shuffleQuestions: input.shuffleQuestions,
        shuffleOptions: input.shuffleOptions,
      } as ExamSchedule;
      exams.set(exam.id, exam);
      writeQuestions(exam.id, input.questions);
      return exam;
    },
    async update(
      examId: string,
      build: (current: ExamSchedule, startedCount: number) => ExamUpdate,
    ): Promise<ExamUpdateResult | null> {
      const current = exams.get(examId);
      if (!current) return null;
      const startedCount = [...sessions.values()].filter(
        (s) => s.examScheduleId === examId,
      ).length;
      const change = build(current, startedCount);
      const previousFileId = current.fileQuestionId;
      const updated: ExamSchedule = {
        ...current,
        examName: change.examName,
        startTime: change.startTime,
        endTime: change.endTime,
        durationMinutes: change.durationMinutes,
        maxAttempts: change.maxAttempts,
        showResults: change.showResults,
        ...(change.content && {
          format: change.content.format,
          fileQuestionId: change.content.fileQuestionId,
          shuffleQuestions: change.content.shuffleQuestions,
          shuffleOptions: change.content.shuffleOptions,
        }),
      };
      exams.set(examId, updated);
      if (change.content) {
        const oldQs = questions.get(examId) ?? [];
        for (const q of oldQs) options.delete(q.id);
        writeQuestions(examId, change.content.questions);
      }
      return { exam: updated, previousFileId };
    },
    async findById(id: string): Promise<ExamSchedule | null> {
      return exams.get(id) ?? null;
    },
    async findByIds(ids: string[]): Promise<ExamSchedule[]> {
      return ids
        .map((id) => exams.get(id))
        .filter((e): e is ExamSchedule => Boolean(e));
    },
    async findByClassIdsAndFormat(
      classIds: string[],
      format: ExamFormat,
    ): Promise<ExamSchedule[]> {
      const set = new Set(classIds);
      return [...exams.values()].filter(
        (e) => set.has(e.classId) && e.format === format,
      );
    },
    async countQuestions(examId: string): Promise<number> {
      return (questions.get(examId) ?? []).length;
    },
    async findContent(examId: string): Promise<ExamContent> {
      const qs = [...(questions.get(examId) ?? [])].sort(
        (a, b) => a.orderIndex - b.orderIndex,
      );
      const map = new Map<string, ExamQuestionOption[]>();
      for (const q of qs) {
        map.set(q.id, [...(options.get(q.id) ?? [])]);
      }
      return { questions: qs, optionsByQuestionId: map };
    },
    async hasSessions(examId: string): Promise<boolean> {
      return [...sessions.values()].some((s) => s.examScheduleId === examId);
    },
    async countSessions(examId: string): Promise<number> {
      return [...sessions.values()].filter((s) => s.examScheduleId === examId)
        .length;
    },
    async deleteById(id: string): Promise<void> {
      const oldQs = questions.get(id) ?? [];
      for (const q of oldQs) options.delete(q.id);
      questions.delete(id);
      exams.delete(id);
    },
    async findSchedulesByIds(ids: string[]): Promise<ExamSchedule[]> {
      return ids
        .map((id) => exams.get(id))
        .filter((e): e is ExamSchedule => Boolean(e));
    },
  };

  const sessionRepo = {
    async findById(id: string): Promise<ExamSession | null> {
      return sessions.get(id) ?? null;
    },
    async findByStudentAndExam(
      examScheduleId: string,
      studentId: string,
    ): Promise<ExamSession[]> {
      return [...sessions.values()]
        .filter(
          (s) =>
            s.examScheduleId === examScheduleId && s.studentId === studentId,
        )
        .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    },
    async findByExam(examScheduleId: string): Promise<ExamSession[]> {
      return [...sessions.values()]
        .filter((s) => s.examScheduleId === examScheduleId)
        .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    },
    async findByStudentInExams(
      studentId: string,
      examScheduleIds: string[],
    ): Promise<ExamSession[]> {
      const set = new Set(examScheduleIds);
      return [...sessions.values()]
        .filter(
          (s) => s.studentId === studentId && set.has(s.examScheduleId),
        )
        .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    },
    async createSession(
      examScheduleId: string,
      studentId: string,
      startedAt: Date,
    ): Promise<ExamSession> {
      const session: ExamSession = {
        id: randomUUID(),
        examScheduleId,
        studentId,
        status: ExamSessionStatus.IN_PROGRESS,
        score: null,
        startedAt,
        endedAt: null,
        submittedAt: null,
        comment: null,
        gradedAt: null,
        resultApprovedBy: null,
        resultNotified: false,
      } as ExamSession;
      sessions.set(session.id, session);
      return session;
    },
    async findAnswers(
      sessionId: string,
    ): Promise<ReadonlyMap<string, string | SavedSessionAnswer>> {
      return new Map(answers.get(sessionId) ?? []);
    },
    async findAnswersBySessions(
      sessionIds: string[],
    ): Promise<
      ReadonlyMap<string, ReadonlyMap<string, string | SavedSessionAnswer>>
    > {
      const out = new Map<
        string,
        ReadonlyMap<string, string | SavedSessionAnswer>
      >();
      for (const sid of sessionIds) {
        const map = answers.get(sid);
        if (map) out.set(sid, new Map(map));
      }
      return out;
    },
    async saveAnswers(
      sessionId: string,
      writes: readonly SessionAnswerWrite[],
      _answeredAt: Date,
    ): Promise<void> {
      let map = answers.get(sessionId);
      if (!map) {
        map = new Map();
        answers.set(sessionId, map);
      }
      for (const item of writes) {
        const hasOptionId =
          item.optionId !== null && item.optionId !== undefined;
        const hasOptionIds =
          Array.isArray(item.optionIds) && item.optionIds.length > 0;
        const hasText =
          Array.isArray(item.textAnswers) &&
          item.textAnswers.some((t) => t.trim() !== '');
        if (!hasOptionId && !hasOptionIds && !hasText) {
          map.delete(item.questionId);
          continue;
        }
        const selectedOptionIds = hasOptionIds
          ? [...(item.optionIds as string[])]
          : hasOptionId
            ? [item.optionId as string]
            : [];
        const textAnswers = hasText ? [...(item.textAnswers as string[])] : [];
        map.set(item.questionId, {
          selectedOptionId: item.optionId ?? selectedOptionIds[0] ?? null,
          selectedOptionIds,
          textAnswers,
        });
      }
    },
    async findFileIds(sessionId: string): Promise<string[]> {
      return [...(sessionFiles.get(sessionId) ?? [])];
    },
    async findFileIdsBySessions(
      sessionIds: string[],
    ): Promise<Map<string, string[]>> {
      const map = new Map<string, string[]>();
      for (const sid of sessionIds) {
        map.set(sid, [...(sessionFiles.get(sid) ?? [])]);
      }
      return map;
    },
    async saveSessionFiles(
      sessionId: string,
      fileIds: readonly string[],
      submittedAt: Date,
    ): Promise<ExamSession> {
      const existing = sessions.get(sessionId);
      if (!existing) throw new Error('Session not found');
      const updated: ExamSession = { ...existing, submittedAt };
      sessions.set(sessionId, updated);
      sessionFiles.set(sessionId, [...fileIds]);
      return updated;
    },
    async finalizeSession(
      sessionId: string,
      update: { readonly score: number | null; readonly endedAt: Date },
    ): Promise<ExamSession> {
      const existing = sessions.get(sessionId);
      if (!existing) throw new Error('Session not found');
      const updated: ExamSession = {
        ...existing,
        status: ExamSessionStatus.COMPLETED,
        score: update.score,
        endedAt: update.endedAt,
      };
      sessions.set(sessionId, updated);
      return updated;
    },
    async saveGrade(
      sessionId: string,
      input: {
        readonly score: number;
        readonly comment: string | null;
        readonly gradedAt: Date;
        readonly approvedBy: string | null;
        readonly endedAt: Date;
      },
    ): Promise<ExamSession> {
      const existing = sessions.get(sessionId);
      if (!existing) throw new Error('Session not found');
      const updated: ExamSession = {
        ...existing,
        status: ExamSessionStatus.COMPLETED,
        score: input.score,
        comment: input.comment,
        gradedAt: input.gradedAt,
        resultApprovedBy: input.approvedBy,
        endedAt: input.endedAt,
        resultNotified: false,
      };
      sessions.set(sessionId, updated);
      return updated;
    },
  };

  return { exams, questions, options, sessions, examRepo, sessionRepo };
}

/** In-memory GradebookRepository matching the abstract class contract. */
export function createInMemoryGradebookStore(initial?: {
  classCode?: string;
  columns?: GradeColumnDef[];
  students?: GradeStudent[];
  scores?: GradeScoreRow[];
}) {
  const state = {
    classCode: initial?.classCode ?? 'CS101-01',
    columns: initial?.columns ?? ([] as GradeColumnDef[]),
    students: initial?.students ?? ([] as GradeStudent[]),
    scores: initial?.scores ?? ([] as GradeScoreRow[]),
  };

  return {
    state,
    repository: {
      async getClassCode(): Promise<string> {
        return state.classCode;
      },
      async listColumns(): Promise<GradeColumnDef[]> {
        return state.columns;
      },
      async listStudents(): Promise<GradeStudent[]> {
        return state.students;
      },
      async listScores(): Promise<GradeScoreRow[]> {
        return state.scores;
      },
    },
  };
}

export function createStubFileFacade() {
  return {
    getDownloadLink: async (fileId: string) => ({
      fileId,
      fileName: 'stub.pdf',
      fileType: 'application/pdf',
      fileSize: 100,
      downloadUrl: `https://test.local/${fileId}`,
    }),
    assertOwnedReadyFile: async () => ({
      fileName: 'stub.pdf',
      fileType: 'application/pdf',
    }),
    assertOwnedReadyFileOfPurpose: async () => undefined,
    deleteFile: async () => undefined,
    assertOwnedReadyFiles: async () => undefined,
    getDownloadLinks: async (fileIds: string[]) =>
      fileIds.map((fileId) => ({
        fileId,
        fileName: `${fileId}.txt`,
        fileType: 'text/plain',
        fileSize: 100,
        downloadUrl: `https://test.local/${fileId}`,
      })),
    deleteFiles: async () => undefined,
    checkStorageHealth: async () => ({
      reachable: true,
      latencyMs: 1,
      bucket: 'test-bucket',
      region: 'ap-southeast-1',
    }),
  };
}

export function createStubZaloFacade() {
  return {
    notifyNewAssignment: async () => undefined,
    notifyGradePublished: async () => undefined,
    notifySectionOpened: async () => undefined,
    notifyExamOpened: async () => undefined,
    notifyExamGraded: async () => undefined,
  };
}
