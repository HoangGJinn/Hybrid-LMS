import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { getAuditContext } from '../../audit/context/audit-context.js';
import { HttpMetricsStore } from '../services/http-metrics.store.js';
import { normalizeRoutePath } from '../utils/cgroup-linux.util.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SLOW_REQUEST_MS = 1000;

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(HttpMetricsInterceptor.name);

  constructor(private readonly store: HttpMetricsStore) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const rawUrl = req.originalUrl || req.url || '/';

    if (req.method === 'OPTIONS' || this.store.shouldIgnorePath(rawUrl)) {
      return next.handle();
    }

    const startedAt = performance.now();
    this.store.incrementInFlight();

    let settled = false;
    const settleInFlight = () => {
      if (settled) return;
      settled = true;
      this.store.decrementInFlight();
    };

    res.once('close', settleInFlight);
    res.once('finish', () => {
      settleInFlight();
      const routeTemplate = (req.route as { path?: string } | undefined)?.path;
      const { method, route } = normalizeRoutePath(
        req.method,
        req.baseUrl ?? '',
        typeof routeTemplate === 'string' ? routeTemplate : undefined,
        rawUrl,
      );
      const durationMs = performance.now() - startedAt;
      this.store.recordRequest({
        method,
        route,
        statusCode: res.statusCode,
        durationMs,
      });

      this.logNotableRequest(method, route, res.statusCode, durationMs);
    });

    return next.handle();
  }

  /** Logs mutating feature requests, slow endpoints, and 4xx warnings for centralized CloudWatch tracing; 5xx errors are logged by AllExceptionsFilter. */
  private logNotableRequest(
    method: string,
    route: string,
    statusCode: number,
    durationMs: number,
  ): void {
    if (statusCode >= 500) return;
    const isMutating = MUTATING_METHODS.has(method);
    const isClientError = statusCode >= 400;
    const isSlow = durationMs >= SLOW_REQUEST_MS;
    if (!isMutating && !isClientError && !isSlow) return;

    const reqId = getAuditContext()?.requestId ?? '-';
    const line = `[HTTP] ${method} ${route} -> ${statusCode} (${Math.round(durationMs)}ms) req=${reqId}`;
    if (isClientError || isSlow) {
      this.logger.warn(line);
      return;
    }
    this.logger.log(line);
  }
}
