import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import * as winston from 'winston';
import 'winston-daily-rotate-file';

const serializeRemainingParam = (param: unknown): unknown => {
  if (param instanceof Error) {
    return {
      errorName: param.name,
      errorMessage: param.message,
      ...(param.stack ? { stack: param.stack } : {}),
    };
  }
  return param;
};

const extractTrailingMeta = (
  remaining: unknown[],
  meta: Record<string, unknown>,
  isError: boolean,
): void => {
  if (typeof remaining[remaining.length - 1] === 'string') {
    const last = remaining.pop() as string;
    if (isError && remaining.length === 0 && last.includes('\n')) {
      meta.stack = last;
    } else {
      meta.context = last;
    }
  }

  if (isError && typeof remaining[remaining.length - 1] === 'string') {
    meta.stack = remaining.pop() as string;
  }
};

const appendLogParam = (
  param: unknown,
  meta: Record<string, unknown>,
  extra: unknown[],
): void => {
  if (param instanceof Error && meta.errorMessage === undefined) {
    meta.errorName = param.name;
    meta.errorMessage = param.message;
    if (param.stack && meta.stack === undefined) {
      meta.stack = param.stack;
    }
    return;
  }
  extra.push(serializeRemainingParam(param));
};

const buildLogMeta = (
  optionalParams: unknown[],
  isError = false,
): Record<string, unknown> => {
  if (optionalParams.length === 0) return {};

  const remaining = [...optionalParams];
  const meta: Record<string, unknown> = {};
  extractTrailingMeta(remaining, meta, isError);

  const extra: unknown[] = [];
  for (const param of remaining) {
    appendLogParam(param, meta, extra);
  }

  if (extra.length > 0) {
    meta.details = extra.length === 1 ? extra[0] : extra;
  }

  return meta;
};

@Injectable()
export class LoggerService implements NestLoggerService {
  private readonly logger: winston.Logger;

  constructor() {
    const isProduction = process.env.NODE_ENV === 'production';

    const dailyRotateFileTransport = new winston.transports.DailyRotateFile({
      filename: 'logs/application-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '14d',
    });

    const consoleTransport = new winston.transports.Console({
      format: isProduction
        ? winston.format.combine(
            winston.format.timestamp(),
            winston.format.errors({ stack: true }),
            winston.format.json(),
          )
        : winston.format.combine(
            winston.format.colorize(),
            winston.format.simple(),
          ),
    });

    this.logger = winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      transports: [consoleTransport, dailyRotateFileTransport],
    });
  }

  log(message: unknown, ...optionalParams: unknown[]) {
    this.logger.info(String(message), buildLogMeta(optionalParams));
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    this.logger.error(String(message), buildLogMeta(optionalParams, true));
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    this.logger.warn(String(message), buildLogMeta(optionalParams));
  }

  debug(message: unknown, ...optionalParams: unknown[]) {
    this.logger.debug(String(message), buildLogMeta(optionalParams));
  }

  verbose(message: unknown, ...optionalParams: unknown[]) {
    this.logger.verbose(String(message), buildLogMeta(optionalParams));
  }
}
