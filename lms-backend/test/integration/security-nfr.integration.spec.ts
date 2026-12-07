import 'reflect-metadata';
import {
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor.js';
import { Role } from '../../src/common/enums/role.enum.js';
import { AcademicFacade } from '../../src/modules/academic/facades/academic.facade.js';
import { ParticipantController } from '../../src/modules/academic/controllers/participant.controller.js';
import { ClassAccessPolicy } from '../../src/modules/academic/policies/class-access.policy.js';
import { ClassRepository } from '../../src/modules/academic/repositories/class.repository.js';
import { ClassStudentRepository } from '../../src/modules/academic/repositories/class-student.repository.js';
import { SemesterRepository } from '../../src/modules/academic/repositories/semester.repository.js';
import { SubjectRepository } from '../../src/modules/academic/repositories/subject.repository.js';
import { ClassService } from '../../src/modules/academic/services/class.service.js';
import { ParticipantService } from '../../src/modules/academic/services/participant.service.js';
import { SemesterService } from '../../src/modules/academic/services/semester.service.js';
import { SubjectService } from '../../src/modules/academic/services/subject.service.js';
import {
  ADMIN_REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from '../../src/modules/auth/constants/refresh-cookie-name.constant.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { RefreshToken } from '../../src/modules/auth/entities/refresh-token.entity.js';
import { AuthService } from '../../src/modules/auth/services/auth.service.js';
import { GoogleAuthService } from '../../src/modules/auth/services/google-auth.service.js';
import { RefreshTokenService } from '../../src/modules/auth/services/refresh-token.service.js';
import { TokenService } from '../../src/modules/auth/services/token.service.js';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy.js';
import { LecturerExamController } from '../../src/modules/exam/controllers/lecturer-exam.controller.js';
import { ExamGradingService } from '../../src/modules/exam/services/exam-grading.service.js';
import { UserController } from '../../src/modules/user/controllers/user.controller.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import { AuditLogController } from '../../src/shared/audit/controllers/audit-log.controller.js';
import type { AuditLog } from '../../src/shared/audit/entities/audit-log.entity.js';
import { AuditAction } from '../../src/shared/audit/enums/audit-action.enum.js';
import { AuditCategory } from '../../src/shared/audit/enums/audit-category.enum.js';
import { AuditFacade } from '../../src/shared/audit/facades/audit.facade.js';
import { AuditContextInterceptor } from '../../src/shared/audit/interceptors/audit-context.interceptor.js';
import { AuditLogRepository } from '../../src/shared/audit/repositories/audit-log.repository.js';
import { AuditLogService } from '../../src/shared/audit/services/audit-log.service.js';
import {
  createInMemoryAcademicStore,
  createInMemoryRefreshTokenRepository,
  createInMemoryUserStore,
} from './helpers/in-memory-stores.js';

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const FOURTEEN_DAYS_SECONDS = 14 * 24 * 60 * 60;

const getSetCookieList = (header: string | string[] | undefined): string[] => {
  if (!header) return [];
  return Array.isArray(header) ? header : [header];
};

const extractCookiePair = (
  header: string | string[] | undefined,
  cookieName: string,
): string => {
  const raw = getSetCookieList(header).find((c) => c.startsWith(`${cookieName}=`));
  return raw ? raw.split(';')[0] : '';
};

describe('Security, Session & RBAC NFR Verification (Section 2.3.3.1)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let semesterService: SemesterService;
  let subjectService: SubjectService;
  let classService: ClassService;
  let userStore: ReturnType<typeof createInMemoryUserStore>;
  let refreshTokenRepo: ReturnType<typeof createInMemoryRefreshTokenRepository>;
  let academicStore: ReturnType<typeof createInMemoryAcademicStore>;
  let auditRecords: Array<Partial<AuditLog>>;

  beforeAll(async () => {
    userStore = createInMemoryUserStore();
    refreshTokenRepo = createInMemoryRefreshTokenRepository();
    academicStore = createInMemoryAcademicStore(userStore);
    auditRecords = [];

    const inMemoryAuditRepo = {
      async insert(data: Partial<AuditLog>): Promise<void> {
        auditRecords.push(data);
      },
      async findActorDetails(userId: string) {
        const user = userStore.users.get(userId);
        if (!user) return null;
        return {
          fullName: user.fullName,
          email: user.email,
          role: user.role,
        };
      },
      async findPage() {
        return [[], 0] as const;
      },
      async findById() {
        return null;
      },
      async findRecent() {
        return [];
      },
      async findForExport() {
        return [];
      },
    };

    const configValues: Record<string, unknown> = {
      'jwt.secret': 'nfr-security-secret',
      REFRESH_TOKEN_TTL: FOURTEEN_DAYS_MS,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: 'nfr-security-secret',
          signOptions: { expiresIn: 1800 },
        }),
      ],
      controllers: [
        AuthController,
        UserController,
        AuditLogController,
        ParticipantController,
        LecturerExamController,
      ],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: AuditContextInterceptor },
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
        AuthService,
        TokenService,
        RefreshTokenService,
        JwtStrategy,
        UserFacade,
        UserService,
        SemesterService,
        SubjectService,
        ClassService,
        ParticipantService,
        ClassAccessPolicy,
        AcademicFacade,
        AuditFacade,
        AuditLogService,
        { provide: UserRepository, useValue: userStore.repository },
        {
          provide: getRepositoryToken(RefreshToken),
          useValue: refreshTokenRepo,
        },
        { provide: SemesterRepository, useValue: academicStore.semesterRepo },
        { provide: SubjectRepository, useValue: academicStore.subjectRepo },
        { provide: ClassRepository, useValue: academicStore.classRepo },
        {
          provide: ClassStudentRepository,
          useValue: academicStore.classStudentRepo,
        },
        { provide: AuditLogRepository, useValue: inMemoryAuditRepo },
        {
          provide: GoogleAuthService,
          useValue: { verifyToken: vi.fn() },
        },
        {
          provide: ExamGradingService,
          useValue: { getLecturerQueue: vi.fn().mockResolvedValue([]) },
        },
        {
          provide: ConfigService,
          useValue: {
            get: <T>(key: string): T | undefined =>
              configValues[key] as T | undefined,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useLogger(false);
    await app.init();

    jwtService = moduleRef.get(JwtService);
    semesterService = moduleRef.get(SemesterService);
    subjectService = moduleRef.get(SubjectService);
    classService = moduleRef.get(ClassService);
  });

  beforeEach(() => {
    refreshTokenRepo.tokens.length = 0;
    auditRecords.length = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  it('issues 1800s (30-min) JWT access token and 14-day httpOnly refresh cookie scoped to /api/auth', async () => {
    const email = 'ttl.student@school.edu.vn';
    await userStore.seedAccount({
      email,
      fullName: 'TTL Student',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: email, password: 'Password123!' })
      .expect(200);

    const decoded = jwtService.decode(res.body.data.accessToken) as {
      iat: number;
      exp: number;
      role: Role;
    };
    expect(decoded.role).toBe(Role.STUDENT);
    expect(decoded.exp - decoded.iat).toBe(1800);

    const cookies = getSetCookieList(res.headers['set-cookie']);
    const refreshCookie = cookies.find((c) =>
      c.startsWith(`${REFRESH_COOKIE_NAME}=`),
    );
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/auth');
    expect(refreshCookie).toContain(`Max-Age=${FOURTEEN_DAYS_SECONDS}`);
  });

  it('rotates refresh tokens, revokes token family on reuse past 10s grace window, and records audit log with requestId', async () => {
    const email = 'reuse.student@school.edu.vn';
    await userStore.seedAccount({
      email,
      fullName: 'Reuse Student',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: email, password: 'Password123!' })
      .expect(200);

    const cookie1 = extractCookiePair(
      loginRes.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    );
    expect(cookie1).toBeTruthy();

    const refreshRes = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie1)
      .expect(200);

    const cookie2 = extractCookiePair(
      refreshRes.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    );
    expect(cookie2).toBeTruthy();
    expect(cookie2).not.toBe(cookie1);

    // Simulate replay occurring 15s (> 10s grace window) after rotation
    const rotatedRecord = refreshTokenRepo.tokens.find(
      (t) => t.revokedAt !== null,
    );
    expect(rotatedRecord).toBeDefined();
    rotatedRecord!.revokedAt = new Date(Date.now() - 15_000);

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie1)
      .set('X-Request-Id', 'req-reuse-attack-01')
      .expect(401);

    // Entire family must be revoked so even the newest valid cookie fails
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie2)
      .expect(401);

    const reuseAudit = auditRecords.find(
      (r) => r.action === AuditAction.REFRESH_TOKEN_REUSED,
    );
    expect(reuseAudit).toMatchObject({
      category: AuditCategory.SECURITY,
      action: AuditAction.REFRESH_TOKEN_REUSED,
      requestId: 'req-reuse-attack-01',
    });
  });

  it('enforces Learning vs Admin portal isolation and audits blocked attempts', async () => {
    await userStore.seedAccount({
      email: 'portal.student@school.edu.vn',
      fullName: 'Portal Student',
      role: Role.STUDENT,
      password: 'Password123!',
    });
    await userStore.seedAccount({
      email: 'portal.lecturer@school.edu.vn',
      fullName: 'Portal Lecturer',
      role: Role.LECTURER,
      password: 'Password123!',
    });
    await userStore.seedAccount({
      email: 'portal.admin@school.edu.vn',
      fullName: 'Portal Admin',
      role: Role.ADMIN,
      password: 'Password123!',
    });

    // Student & Lecturer blocked on Admin Portal
    const blockedStudent = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3001')
      .send({
        username: 'portal.student@school.edu.vn',
        password: 'Password123!',
      })
      .expect(403);
    expect(blockedStudent.headers['set-cookie']).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3001')
      .send({
        username: 'portal.lecturer@school.edu.vn',
        password: 'Password123!',
      })
      .expect(403);

    // Admin blocked on Learning Portal
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3000')
      .send({
        username: 'portal.admin@school.edu.vn',
        password: 'Password123!',
      })
      .expect(403);

    // Admin allowed on Admin Portal with admin_refresh_token cookie
    const adminOk = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3001')
      .send({
        username: 'portal.admin@school.edu.vn',
        password: 'Password123!',
      })
      .expect(200);

    const adminCookie = getSetCookieList(adminOk.headers['set-cookie']).find(
      (c) => c.startsWith(`${ADMIN_REFRESH_COOKIE_NAME}=`),
    );
    expect(adminCookie).toBeDefined();
    expect(adminCookie).toContain('HttpOnly');
    expect(adminCookie).toContain('Path=/api/auth');

    const blockedEvents = auditRecords.filter(
      (r) => r.action === AuditAction.LOGIN_BLOCKED,
    );
    expect(blockedEvents).toHaveLength(3);
  });

  it('blocks unauthenticated requests, vertical RBAC escalation, and cross-lecturer class access while auditing valid mutations', async () => {
    const ownerLecturer = await userStore.seedAccount({
      email: 'rbac.owner@school.edu.vn',
      fullName: 'Owner Lecturer',
      role: Role.LECTURER,
      password: 'Password123!',
    });
    const otherLecturer = await userStore.seedAccount({
      email: 'rbac.other@school.edu.vn',
      fullName: 'Other Lecturer',
      role: Role.LECTURER,
      password: 'Password123!',
    });
    const student = await userStore.seedAccount({
      email: 'rbac.student@school.edu.vn',
      fullName: 'RBAC Student',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const semester = await semesterService.create({
      semesterCode: 'HK262',
      name: 'Spring 2026',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-05-30T00:00:00.000Z',
    });
    const subject = await subjectService.create({
      subjectCode: 'SEC101',
      name: 'Web Security',
    });
    const cls = await classService.create({
      classCode: 'SEC101-01',
      name: 'Web Security Class 1',
      semesterId: semester.id,
      subjectId: subject.id,
      lecturerId: ownerLecturer.id,
    });

    // Unauthenticated requests -> 401
    await request(app.getHttpServer()).get('/api/users').expect(401);
    await request(app.getHttpServer()).get('/api/audit-logs').expect(401);
    await request(app.getHttpServer())
      .get('/api/lecturer/exam-submissions')
      .expect(401);

    const loginToken = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ username: email, password: 'Password123!' })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    const studentToken = await loginToken(student.email);
    const otherLecturerToken = await loginToken(otherLecturer.email);
    const ownerLecturerToken = await loginToken(ownerLecturer.email);

    // Vertical escalation: Student -> Lecturer & Admin routes -> 403
    await request(app.getHttpServer())
      .get('/api/lecturer/exam-submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    // Vertical escalation: Lecturer -> Admin routes -> 403
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${ownerLecturerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${ownerLecturerToken}`)
      .send({
        email: 'illegal.lecturer@school.edu.vn',
        fullName: 'Illegal',
        role: Role.LECTURER,
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${ownerLecturerToken}`)
      .expect(403);

    // Horizontal isolation: another lecturer cannot modify someone else's class
    await request(app.getHttpServer())
      .post(`/api/classes/${cls.id}/participants`)
      .set('Authorization', `Bearer ${otherLecturerToken}`)
      .send({ studentId: student.id })
      .expect(403);

    // Owning lecturer succeeds with traceable Audit Log + requestId
    await request(app.getHttpServer())
      .post(`/api/classes/${cls.id}/participants`)
      .set('Authorization', `Bearer ${ownerLecturerToken}`)
      .set('X-Request-Id', 'req-part-add-01')
      .send({ studentId: student.id })
      .expect(201);

    const participantAudit = auditRecords.find(
      (r) => r.action === AuditAction.PARTICIPANT_ADDED,
    );
    expect(participantAudit).toMatchObject({
      action: AuditAction.PARTICIPANT_ADDED,
      actorId: ownerLecturer.id,
      entityId: student.id,
      requestId: 'req-part-add-01',
    });
  });
});
