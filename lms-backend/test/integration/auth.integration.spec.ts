import 'reflect-metadata';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../../src/common/enums/role.enum.js';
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
import type { JwtPayload } from '../../src/modules/auth/types/jwt-payload.type.js';
import { UserFacade } from '../../src/modules/user/facades/user.facade.js';
import { UserRepository } from '../../src/modules/user/repositories/user.repository.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import {
  createInMemoryRefreshTokenRepository,
  createInMemoryUserStore,
} from './helpers/in-memory-stores.js';

describe('AuthModule Integration (Controller + Service + Token + Refresh + JwtStrategy + UserFacade)', () => {
  let controller: AuthController;
  let authService: AuthService;
  let jwtService: JwtService;
  let jwtStrategy: JwtStrategy;
  let userStore: ReturnType<typeof createInMemoryUserStore>;
  let refreshTokenRepo: ReturnType<typeof createInMemoryRefreshTokenRepository>;
  let mockGoogleAuth: { verifyToken: ReturnType<typeof vi.fn> };

  const buildMockResponse = () => {
    const cookies: Record<string, string> = {};
    const cleared: string[] = [];
    const res = {
      cookie: vi.fn((name: string, value: string) => {
        cookies[name] = value;
      }),
      clearCookie: vi.fn((name: string) => {
        cleared.push(name);
        delete cookies[name];
      }),
    } as unknown as Response;
    return { res, cookies, cleared };
  };

  beforeEach(async () => {
    userStore = createInMemoryUserStore();
    refreshTokenRepo = createInMemoryRefreshTokenRepository();
    mockGoogleAuth = { verifyToken: vi.fn() };

    const configValues: Record<string, unknown> = {
      'jwt.secret': 'integration-jwt-secret',
      ADMIN_EMAILS: 'superadmin@school.edu.vn',
      REFRESH_TOKEN_TTL: 1_209_600_000,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'integration-jwt-secret',
          signOptions: { expiresIn: 1800 },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        TokenService,
        RefreshTokenService,
        JwtStrategy,
        UserFacade,
        UserService,
        { provide: UserRepository, useValue: userStore.repository },
        {
          provide: getRepositoryToken(RefreshToken),
          useValue: refreshTokenRepo,
        },
        { provide: GoogleAuthService, useValue: mockGoogleAuth },
        {
          provide: ConfigService,
          useValue: {
            get: <T>(key: string): T | undefined =>
              configValues[key] as T | undefined,
          },
        },
      ],
    }).compile();

    controller = moduleRef.get(AuthController);
    authService = moduleRef.get(AuthService);
    jwtService = moduleRef.get(JwtService);
    jwtStrategy = moduleRef.get(JwtStrategy);
  });

  it('authenticates credentials via bcrypt and issues a real JWT verified by JwtStrategy', async () => {
    await userStore.seedAccount({
      email: 'sv01@school.edu.vn',
      fullName: 'Nguyen Van A',
      role: Role.STUDENT,
      code: 'SV26000001',
      password: 'Password123!',
    });

    const session = await authService.loginWithCredentials(
      { username: 'sv01@school.edu.vn', password: 'Password123!' },
      [Role.STUDENT, Role.LECTURER],
    );

    const decoded = jwtService.verify<JwtPayload>(session.accessToken);
    expect(decoded.email).toBe('sv01@school.edu.vn');
    expect(decoded.role).toBe(Role.STUDENT);

    const authenticated = await jwtStrategy.validate(decoded);
    expect(authenticated).toEqual({
      id: session.user.id,
      email: 'sv01@school.edu.vn',
      role: Role.STUDENT,
    });
  });

  it('resolves studentCode login through UserFacade and populates SessionUser.code', async () => {
    await userStore.seedAccount({
      email: 'sv02@school.edu.vn',
      fullName: 'Tran Thi B',
      role: Role.STUDENT,
      code: 'SV26000088',
      password: 'Password123!',
    });

    const session = await authService.loginWithCredentials({
      username: 'sv26000088',
      password: 'Password123!',
    });

    expect(session.user.email).toBe('sv02@school.edu.vn');
    expect(session.user.code).toBe('SV26000088');
  });

  it('assigns STUDENT on first Google login and ADMIN when email matches ADMIN_EMAILS', async () => {
    mockGoogleAuth.verifyToken.mockResolvedValueOnce({
      googleId: 'g-student-1',
      email: 'first.student@school.edu.vn',
      fullName: 'First Student',
      avatarUrl: null,
    });
    const studentSession = await authService.loginWithGoogle('token-1');
    expect(studentSession.user.role).toBe(Role.STUDENT);
    expect(studentSession.user.code).toMatch(/^SV26\d{6}$/);

    mockGoogleAuth.verifyToken.mockResolvedValueOnce({
      googleId: 'g-admin-1',
      email: 'superadmin@school.edu.vn',
      fullName: 'Super Admin',
      avatarUrl: null,
    });
    const adminSession = await authService.loginWithGoogle('token-2');
    expect(adminSession.user.role).toBe(Role.ADMIN);
    expect(adminSession.user.code).toBeNull();
  });

  it('claims a pre-provisioned LECTURER account on first Google login and rejects a mismatched Google sub', async () => {
    await userStore.repository.createProvisionedUser({
      email: 'lecturer.pre@school.edu.vn',
      fullName: 'Pre Lecturer',
      role: Role.LECTURER,
      code: 'GV26000077',
    });

    mockGoogleAuth.verifyToken.mockResolvedValueOnce({
      googleId: 'g-lec-real',
      email: 'lecturer.pre@school.edu.vn',
      fullName: 'Google Name',
      avatarUrl: 'https://img.local/a.png',
    });
    const claimed = await authService.loginWithGoogle('token-claim');
    expect(claimed.user.role).toBe(Role.LECTURER);
    expect(claimed.user.code).toBe('GV26000077');
    expect(claimed.user.fullName).toBe('Pre Lecturer');

    // A different Google user with the same email is rejected
    mockGoogleAuth.verifyToken.mockResolvedValueOnce({
      googleId: 'g-lec-other',
      email: 'lecturer.pre@school.edu.vn',
      fullName: 'Imposter',
      avatarUrl: null,
    });
    await expect(authService.loginWithGoogle('token-imposter')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rotates refresh tokens across multiple rounds while issuing fresh JWTs', async () => {
    await userStore.seedAccount({
      email: 'rotate@school.edu.vn',
      fullName: 'Rotate User',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const s1 = await authService.loginWithCredentials({
      username: 'rotate@school.edu.vn',
      password: 'Password123!',
    });
    const s2 = await authService.refresh(s1.refreshToken);
    const s3 = await authService.refresh(s2.refreshToken);

    expect(s2.refreshToken).not.toBe(s1.refreshToken);
    expect(s3.refreshToken).not.toBe(s2.refreshToken);
    expect(jwtService.verify<JwtPayload>(s3.accessToken).sub).toBe(s1.user.id);
  });

  it('revokes the entire refresh token family when a stale rotated token is reused past grace window', async () => {
    await userStore.seedAccount({
      email: 'reuse@school.edu.vn',
      fullName: 'Reuse User',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const s1 = await authService.loginWithCredentials({
      username: 'reuse@school.edu.vn',
      password: 'Password123!',
    });
    const s2 = await authService.refresh(s1.refreshToken);

    // Backdate s1 revocation beyond REUSE_GRACE_MS (10s) so reuse triggers family revocation
    const revokedToken = refreshTokenRepo.tokens.find((t) => t.revokedAt !== null);
    expect(revokedToken).toBeDefined();
    revokedToken!.revokedAt = new Date(Date.now() - 30_000);

    await expect(authService.refresh(s1.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
    // The newest token s2 in the same family must now be revoked too
    await expect(authService.refresh(s2.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('blocks refresh and invalidates JWT validation when a user is deactivated mid-session', async () => {
    const user = await userStore.seedAccount({
      email: 'deactivated@school.edu.vn',
      fullName: 'Active Then Disabled',
      role: Role.STUDENT,
      password: 'Password123!',
    });

    const session = await authService.loginWithCredentials({
      username: 'deactivated@school.edu.vn',
      password: 'Password123!',
    });
    const decoded = jwtService.verify<JwtPayload>(session.accessToken);

    await userStore.repository.setActive(user.id, false);

    await expect(jwtStrategy.validate(decoded)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(authService.refresh(session.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('isolates admin vs learning portal cookies through AuthController and revokes session on logout', async () => {
    await userStore.seedAccount({
      email: 'admin.ctrl@school.edu.vn',
      fullName: 'Admin Ctrl',
      role: Role.ADMIN,
      password: 'Password123!',
    });

    const { res: blockedRes } = buildMockResponse();
    await expect(
      controller.login(
        { username: 'admin.ctrl@school.edu.vn', password: 'Password123!' },
        blockedRes,
        { headers: { origin: 'http://localhost:3000' } } as unknown as Request,
      ),
    ).rejects.toThrow(ForbiddenException);

    const { res: adminRes, cookies } = buildMockResponse();
    await controller.login(
      { username: 'admin.ctrl@school.edu.vn', password: 'Password123!' },
      adminRes,
      { headers: { origin: 'http://localhost:3001' } } as unknown as Request,
    );
    const adminCookie = cookies[ADMIN_REFRESH_COOKIE_NAME];
    expect(adminCookie).toBeTruthy();
    expect(cookies[REFRESH_COOKIE_NAME]).toBeUndefined();

    const { res: logoutRes, cleared } = buildMockResponse();
    const out = await controller.logout(
      {
        cookies: { [ADMIN_REFRESH_COOKIE_NAME]: adminCookie },
        headers: { origin: 'http://localhost:3001' },
      } as unknown as Request,
      logoutRes,
    );
    expect(out).toEqual({ message: 'Logged out successfully' });
    expect(cleared).toContain(ADMIN_REFRESH_COOKIE_NAME);
    await expect(authService.refresh(adminCookie)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
