import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PaginatedResult } from '../../../common/types/paginated-result.type.js';
import { emptyToUndefined } from '../../../common/utils/string.util.js';
import { safeFileName, type ExportedFile } from '../../excel/workbook.util.js';
import { getAuditContext } from '../context/audit-context.js';
import {
  DEFAULT_AUDIT_LIMIT,
  DEFAULT_AUDIT_PAGE,
  type ListAuditLogsQueryDto,
} from '../dto/list-audit-logs-query.dto.js';
import { AuditResult } from '../enums/audit-result.enum.js';
import {
  AuditLogRepository,
  type AuditLogFilters,
} from '../repositories/audit-log.repository.js';
import { AuditLogView } from '../types/audit-log-view.type.js';
import type { RecordAuditInput } from '../types/record-audit-input.type.js';
import { buildAuditLogsWorkbook } from '../utils/audit-log-export.builder.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VN_OFFSET = '+07:00';
const DEFAULT_RECENT_LIMIT = 8;
const MAX_RECENT_LIMIT = 50;

const parseFromDate = (value?: string): Date | undefined => {
  if (!value) return undefined;
  if (DATE_ONLY_PATTERN.test(value)) {
    return new Date(`${value}T00:00:00.000${VN_OFFSET}`);
  }
  return new Date(value);
};

const parseToDate = (value?: string): Date | undefined => {
  if (!value) return undefined;
  if (DATE_ONLY_PATTERN.test(value)) {
    return new Date(`${value}T23:59:59.999${VN_OFFSET}`);
  }
  return new Date(value);
};

const normalizeDateBounds = (
  rawFrom?: string,
  rawTo?: string,
): { readonly from?: Date; readonly to?: Date } => {
  if (
    rawFrom &&
    rawTo &&
    new Date(rawFrom).getTime() > new Date(rawTo).getTime()
  ) {
    return { from: parseFromDate(rawTo), to: parseToDate(rawFrom) };
  }
  return { from: parseFromDate(rawFrom), to: parseToDate(rawTo) };
};

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly auditRepo: AuditLogRepository) {}

  private async resolveActorFields(
    actor?: RecordAuditInput['actor'],
  ): Promise<{
    readonly actorId: string | null;
    readonly actorName: string | null;
    readonly actorEmail: string | null;
    readonly actorRole: string | null;
  }> {
    const actorId = actor?.id ?? null;
    let actorName = actor?.fullName ?? null;
    let actorEmail = actor?.email ?? null;
    let actorRole = actor?.role ?? null;
    if (actorId && (!actorName || !actorEmail || !actorRole)) {
      const details = await this.auditRepo.findActorDetails(actorId);
      if (details) {
        actorName = actorName ?? details.fullName;
        actorEmail = actorEmail ?? details.email;
        actorRole = actorRole ?? details.role;
      }
    }
    return { actorId, actorName, actorEmail, actorRole };
  }

  private extractActorAndContext(
    actor: {
      readonly actorId: string | null;
      readonly actorName: string | null;
      readonly actorEmail: string | null;
      readonly actorRole: string | null;
    },
    ctx: ReturnType<typeof getAuditContext>,
  ) {
    return {
      actorId: actor.actorId,
      actorEmail: actor.actorEmail,
      actorName: actor.actorName,
      actorRole: actor.actorRole,
      ipAddress: ctx?.ipAddress ?? null,
      userAgent: ctx?.userAgent ?? null,
      requestId: ctx?.requestId ?? null,
    };
  }

  private buildRecordPayload(
    input: RecordAuditInput,
    actor: {
      readonly actorId: string | null;
      readonly actorName: string | null;
      readonly actorEmail: string | null;
      readonly actorRole: string | null;
    },
    result: AuditResult,
    ctx: ReturnType<typeof getAuditContext>,
  ) {
    return {
      ...this.extractActorAndContext(actor, ctx),
      category: input.category,
      action: input.action,
      result,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      entityLabel: input.entityLabel?.slice(0, 255) ?? null,
      parentType: input.parentType ?? null,
      parentId: input.parentId ?? null,
      summary: input.summary?.slice(0, 500) ?? null,
      changes: input.changes ?? null,
      metadata: input.metadata ?? null,
    };
  }

  /**
   * Appends a single audit record. Merges request context (IP, UA, requestId, actor) from
   * AsyncLocalStorage and never throws so audit logging never breaks the primary operation.
   */
  async record(input: RecordAuditInput): Promise<void> {
    try {
      const ctx = getAuditContext();
      const actor = await this.resolveActorFields(input.actor ?? ctx?.actor);
      const result = input.result ?? AuditResult.SUCCESS;

      await this.auditRepo.insert(
        this.buildRecordPayload(input, actor, result, ctx),
      );

      this.logger.log(
        `[AUDIT] ${input.category}.${input.action} (${result}) entity=${input.entityType}:${input.entityId ?? '-'} role=${actor.actorRole ?? 'ANON'} req=${ctx?.requestId ?? '-'}`,
      );
    } catch (error) {
      this.logger.error('Failed to write audit log entry', error as Error);
    }
  }

  async list(
    query: ListAuditLogsQueryDto,
  ): Promise<PaginatedResult<AuditLogView>> {
    const page = query.page ?? DEFAULT_AUDIT_PAGE;
    const limit = query.limit ?? DEFAULT_AUDIT_LIMIT;
    const [rows, total] = await this.auditRepo.findPage({
      ...this.toFilters(query),
      page,
      limit,
    });
    return PaginatedResult.of(
      rows.map((row) => AuditLogView.fromEntity(row)),
      total,
      page,
      limit,
    );
  }

  async getById(id: string): Promise<AuditLogView> {
    const row = await this.auditRepo.findById(id);
    if (!row) throw new NotFoundException(`Audit log #${id} not found`);
    return AuditLogView.fromEntity(row);
  }

  async getRecent(
    limit: number = DEFAULT_RECENT_LIMIT,
  ): Promise<AuditLogView[]> {
    const bounded = Math.min(Math.max(limit, 1), MAX_RECENT_LIMIT);
    const rows = await this.auditRepo.findRecent(bounded);
    return rows.map((row) => AuditLogView.fromEntity(row));
  }

  async exportExcel(query: ListAuditLogsQueryDto): Promise<ExportedFile> {
    const rows = await this.auditRepo.findForExport(this.toFilters(query));
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileBaseName = safeFileName(`Audit-Logs-${dateTag}`);
    return {
      fileName: `${fileBaseName}.xlsx`,
      buffer: await buildAuditLogsWorkbook(rows),
    };
  }

  private toFilters(
    query: ListAuditLogsQueryDto,
  ): Omit<AuditLogFilters, 'page' | 'limit'> {
    const { from, to } = normalizeDateBounds(query.from, query.to);
    return {
      category: query.category,
      action: query.action,
      entityType: query.entityType,
      entityId: emptyToUndefined(query.entityId),
      parentId: emptyToUndefined(query.parentId),
      relatedId: emptyToUndefined(query.relatedId),
      actorId: emptyToUndefined(query.actorId),
      requestId: emptyToUndefined(query.requestId),
      result: query.result,
      from,
      to,
      search: emptyToUndefined(query.search),
    };
  }
}
