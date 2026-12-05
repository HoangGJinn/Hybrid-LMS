import type { INestApplication } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { Role } from '../../src/common/enums/role.enum.js';
import { ClassStudent } from '../../src/modules/academic/entities/class-student.entity.js';
import { Class } from '../../src/modules/academic/entities/class.entity.js';
import { Semester } from '../../src/modules/academic/entities/semester.entity.js';
import { Subject } from '../../src/modules/academic/entities/subject.entity.js';
import { Admin } from '../../src/modules/user/entities/admin.entity.js';
import { Lecturer } from '../../src/modules/user/entities/lecturer.entity.js';
import { Student } from '../../src/modules/user/entities/student.entity.js';
import { User } from '../../src/modules/user/entities/user.entity.js';
import { LecturerStatus } from '../../src/modules/user/enums/lecturer-status.enum.js';
import { StudentStatus } from '../../src/modules/user/enums/student-status.enum.js';

export interface SeedUserInput {
  readonly email: string;
  readonly fullName: string;
  readonly role: Role;
  readonly password?: string;
  readonly isActive?: boolean;
  readonly code?: string;
}

export interface SeededUser {
  readonly user: User;
  readonly code: string | null;
  readonly password: string;
}

export interface LoginSession {
  readonly accessToken: string;
  readonly cookies: string;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly fullName: string;
    readonly role: Role;
    readonly code: string | null;
  };
}

export interface AcademicFixture {
  readonly admin: SeededUser;
  readonly lecturer: SeededUser;
  readonly otherLecturer: SeededUser;
  readonly enrolledStudent: SeededUser;
  readonly outsiderStudent: SeededUser;
  readonly semester: Semester;
  readonly subject: Subject;
  readonly classroom: Class;
}

const DEFAULT_PASSWORD = 'Password123!';
let codeCounter = 1;

/** Creates PostgreSQL sequences required by `generateProfileCode` if missing. */
export async function ensureTestSequences(
  dataSource: DataSource,
): Promise<void> {
  await dataSource.query(
    'CREATE SEQUENCE IF NOT EXISTS student_code_seq START 1 INCREMENT 1 NO CYCLE;',
  );
  await dataSource.query(
    'CREATE SEQUENCE IF NOT EXISTS lecturer_code_seq START 1 INCREMENT 1 NO CYCLE;',
  );
}

/** Truncates all entity tables and resets profile code sequences for test isolation. */
export async function resetDatabase(dataSource: DataSource): Promise<void> {
  codeCounter = 1;
  const tableSet = new Set<string>();
  for (const meta of dataSource.entityMetadatas) {
    const quoted = meta.schema
      ? `"${meta.schema}"."${meta.tableName}"`
      : `"${meta.tableName}"`;
    tableSet.add(quoted);
  }
  const tables = [...tableSet];
  if (tables.length > 0) {
    await dataSource.query(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE;`,
    );
  }
  await ensureTestSequences(dataSource);
  await dataSource.query('ALTER SEQUENCE student_code_seq RESTART WITH 1;');
  await dataSource.query('ALTER SEQUENCE lecturer_code_seq RESTART WITH 1;');
}

/** Seeds a User along with its role-specific profile row (Admin / Lecturer / Student). */
export async function seedUser(
  dataSource: DataSource,
  input: SeedUserInput,
): Promise<SeededUser> {
  const password = input.password ?? DEFAULT_PASSWORD;
  const passwordHash = await bcrypt.hash(password, 4);

  const userRepo = dataSource.getRepository(User);
  const user = await userRepo.save(
    userRepo.create({
      email: input.email.toLowerCase(),
      fullName: input.fullName,
      role: input.role,
      passwordHash,
      isActive: input.isActive ?? true,
      ssoId: null,
      ssoProvider: null,
      avatarUrl: null,
    }),
  );

  const suffix = String(codeCounter++).padStart(6, '0');
  let code: string | null = null;

  if (input.role === Role.ADMIN) {
    const adminRepo = dataSource.getRepository(Admin);
    await adminRepo.save(adminRepo.create({ userId: user.id }));
  } else if (input.role === Role.LECTURER) {
    code = input.code ?? `GV26${suffix}`;
    const lecturerRepo = dataSource.getRepository(Lecturer);
    await lecturerRepo.save(
      lecturerRepo.create({
        userId: user.id,
        lecturerCode: code,
        status: LecturerStatus.WORKING,
      }),
    );
  } else {
    code = input.code ?? `SV26${suffix}`;
    const studentRepo = dataSource.getRepository(Student);
    await studentRepo.save(
      studentRepo.create({
        userId: user.id,
        studentCode: code,
        status: StudentStatus.STUDYING,
      }),
    );
  }

  return { user, code, password };
}

/** Formats `Set-Cookie` headers into a `Cookie` request header string. */
export function extractCookies(
  setCookieHeader: string | string[] | undefined,
): string {
  if (!setCookieHeader) return '';
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  return list.map((cookie) => cookie.split(';')[0]).join('; ');
}

/** Logs in via `POST /api/auth/login` and returns the JWT access token and cookies. */
export async function loginAs(
  app: INestApplication,
  creds: {
    readonly username: string;
    readonly password: string;
    readonly origin?: string;
  },
): Promise<LoginSession> {
  const req = request(app.getHttpServer()).post('/api/auth/login');
  if (creds.origin) {
    req.set('Origin', creds.origin);
  }

  const res = await req
    .send({ username: creds.username, password: creds.password })
    .expect(200);

  return {
    accessToken: res.body.data.accessToken as string,
    cookies: extractCookies(res.headers['set-cookie']),
    user: res.body.data.user as LoginSession['user'],
  };
}

/** Seeds a standard academic environment with staff, students, semester, subject, and an enrolled class. */
export async function seedAcademicFixture(
  dataSource: DataSource,
): Promise<AcademicFixture> {
  const admin = await seedUser(dataSource, {
    email: 'admin@school.edu.vn',
    fullName: 'System Admin',
    role: Role.ADMIN,
  });
  const lecturer = await seedUser(dataSource, {
    email: 'lecturer1@school.edu.vn',
    fullName: 'Lecturer One',
    role: Role.LECTURER,
    code: 'GV26000001',
  });
  const otherLecturer = await seedUser(dataSource, {
    email: 'lecturer2@school.edu.vn',
    fullName: 'Lecturer Two',
    role: Role.LECTURER,
    code: 'GV26000002',
  });
  const enrolledStudent = await seedUser(dataSource, {
    email: 'student1@school.edu.vn',
    fullName: 'Student One',
    role: Role.STUDENT,
    code: 'SV26000001',
  });
  const outsiderStudent = await seedUser(dataSource, {
    email: 'student2@school.edu.vn',
    fullName: 'Student Two',
    role: Role.STUDENT,
    code: 'SV26000002',
  });

  const now = Date.now();
  const semesterRepo = dataSource.getRepository(Semester);
  const semester = await semesterRepo.save(
    semesterRepo.create({
      semesterCode: 'HK261',
      name: 'Fall 2026',
      startDate: new Date(now - 7 * 24 * 60 * 60 * 1000),
      endDate: new Date(now + 90 * 24 * 60 * 60 * 1000),
    }),
  );

  const subjectRepo = dataSource.getRepository(Subject);
  const subject = await subjectRepo.save(
    subjectRepo.create({
      subjectCode: 'CS101',
      name: 'Software Testing',
      description: 'Foundations of software quality',
    }),
  );

  const classRepo = dataSource.getRepository(Class);
  const classroom = await classRepo.save(
    classRepo.create({
      classCode: 'CS101-01',
      name: 'Software Testing - Group 01',
      subjectId: subject.id,
      semesterId: semester.id,
      lecturerId: lecturer.user.id,
      isActive: true,
    }),
  );

  const classStudentRepo = dataSource.getRepository(ClassStudent);
  await classStudentRepo.save(
    classStudentRepo.create({
      classId: classroom.id,
      studentId: enrolledStudent.user.id,
    }),
  );

  return {
    admin,
    lecturer,
    otherLecturer,
    enrolledStudent,
    outsiderStudent,
    semester,
    subject,
    classroom,
  };
}
