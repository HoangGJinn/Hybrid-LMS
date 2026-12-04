import { Readable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { DataSource } from 'typeorm';
import { vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import {
  GoogleAuthService,
  type GoogleUserProfile,
} from '../../src/modules/auth/services/google-auth.service.js';
import { FileStorageService } from '../../src/shared/file/services/file-storage.service.js';
import { ensureTestSequences } from './db.helper.js';

export interface MockGoogleAuth {
  verifyToken: ReturnType<
    typeof vi.fn<(idToken: string) => Promise<GoogleUserProfile>>
  >;
}

export interface ApiTestAppContext {
  readonly app: INestApplication;
  readonly dataSource: DataSource;
  readonly mockGoogleAuth: MockGoogleAuth;
  readonly close: () => Promise<void>;
}

/** Boots the real NestJS HTTP app against PostgreSQL, stubbing only external OAuth and S3 calls. */
export async function createApiTestApp(): Promise<ApiTestAppContext> {
  const mockGoogleAuth: MockGoogleAuth = {
    verifyToken: vi.fn<(idToken: string) => Promise<GoogleUserProfile>>(),
  };

  const mockFileStorage: Pick<
    FileStorageService,
    | 'checkBucketHealth'
    | 'createDownloadUrl'
    | 'createUploadForm'
    | 'findObjectInfo'
    | 'openReadStream'
    | 'deleteObject'
  > = {
    checkBucketHealth: async () => ({
      reachable: true,
      latencyMs: 1,
      bucket: 'test-bucket',
      region: 'ap-southeast-1',
    }),
    createDownloadUrl: async ({ storageKey }) =>
      `https://test-bucket.s3.local/${storageKey}`,
    createUploadForm: async ({ storageKey }) => ({
      url: 'https://test-bucket.s3.local/upload',
      fields: { key: storageKey },
    }),
    findObjectInfo: async () => ({
      size: 1024,
      contentType: 'application/octet-stream',
    }),
    openReadStream: async () => Readable.from(['test-file-content']),
    deleteObject: async () => undefined,
  };

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(GoogleAuthService)
    .useValue(mockGoogleAuth)
    .overrideProvider(FileStorageService)
    .useValue(mockFileStorage)
    .compile();

  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useLogger(false);
  await app.init();

  const dataSource = app.get(DataSource);
  await ensureTestSequences(dataSource);

  return {
    app,
    dataSource,
    mockGoogleAuth,
    close: async () => {
      await app.close();
    },
  };
}
