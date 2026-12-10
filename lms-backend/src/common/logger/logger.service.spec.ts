import { afterEach, describe, expect, it, vi } from 'vitest';
import * as winston from 'winston';
import { LoggerService } from './logger.service.js';

describe('LoggerService', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  it('logs structured context and error stack cleanly in production mode', () => {
    process.env.NODE_ENV = 'production';
    const service = new LoggerService();
    const internalLogger = (service as unknown as { logger: winston.Logger })
      .logger;

    const infoSpy = vi
      .spyOn(internalLogger, 'info')
      .mockImplementation(() => internalLogger);
    const errorSpy = vi
      .spyOn(internalLogger, 'error')
      .mockImplementation(() => internalLogger);
    const warnSpy = vi
      .spyOn(internalLogger, 'warn')
      .mockImplementation(() => internalLogger);

    service.log('User logged in', 'AuthService');
    service.warn('Rate threshold near limit', 'MonitoringService');
    service.error('Database failure', 'Error: boom\n  at line 1', 'AuthService');

    expect(infoSpy).toHaveBeenCalledWith('User logged in', {
      context: 'AuthService',
    });
    expect(warnSpy).toHaveBeenCalledWith('Rate threshold near limit', {
      context: 'MonitoringService',
    });
    expect(errorSpy).toHaveBeenCalledWith('Database failure', {
      context: 'AuthService',
      stack: 'Error: boom\n  at line 1',
    });
  });

  it('serializes Error objects cleanly into JSON-safe fields instead of empty objects', () => {
    process.env.NODE_ENV = 'production';
    const service = new LoggerService();
    const internalLogger = (service as unknown as { logger: winston.Logger })
      .logger;
    const errorSpy = vi
      .spyOn(internalLogger, 'error')
      .mockImplementation(() => internalLogger);

    const err = new TypeError('db down');
    service.error('Failed to write audit log entry', err, 'AuditLogService');

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const [loggedMessage, loggedMeta] = errorSpy.mock.calls[0] as unknown[];
    expect(loggedMessage).toBe('Failed to write audit log entry');
    expect(loggedMeta).toMatchObject({
      context: 'AuditLogService',
      errorName: 'TypeError',
      errorMessage: 'db down',
    });

    const serialized = JSON.stringify(loggedMeta);
    expect(serialized).toContain('"errorMessage":"db down"');
    expect(serialized).toContain('"stack"');
  });

  it('handles messages without optional parameters in development mode', () => {
    process.env.NODE_ENV = 'development';
    const service = new LoggerService();
    const internalLogger = (service as unknown as { logger: winston.Logger })
      .logger;
    const infoSpy = vi
      .spyOn(internalLogger, 'info')
      .mockImplementation(() => internalLogger);

    service.log('Server started');

    expect(infoSpy).toHaveBeenCalledWith('Server started', {});
  });
});
