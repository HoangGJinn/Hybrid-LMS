import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Like, QueryFailedError, Repository } from 'typeorm';
import { Document } from '../entities/document.entity.js';
import { KcPrerequisite } from '../entities/kc-prerequisite.entity.js';
import { KnowledgeComponent } from '../entities/knowledge-component.entity.js';

const UNIQUE_VIOLATION = '23505';
const MAX_ATTEMPTS = 3;

export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  'code' in error.driverError &&
  error.driverError.code === UNIQUE_VIOLATION;

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export interface CreateTopicWithDocumentInput {
  readonly subjectId: string;
  readonly baseName: string;
  readonly uploadedBy: string;
  readonly title: string;
  readonly fileId: string;
}

/** All TypeORM access for topics (knowledge components). */
@Injectable()
export class KnowledgeComponentRepository {
  constructor(
    @InjectRepository(KnowledgeComponent)
    private readonly kcOrmRepository: Repository<KnowledgeComponent>,
    private readonly dataSource: DataSource,
  ) {}

  async findById(id: string): Promise<KnowledgeComponent | null> {
    return this.kcOrmRepository.findOne({ where: { id } });
  }

  async findByIds(ids: readonly string[]): Promise<KnowledgeComponent[]> {
    return ids.length === 0 ? [] : this.kcOrmRepository.find({ where: { id: In([...ids]) } });
  }

  /** Topic của các môn, theo thứ tự trong môn. */
  async findBySubjectIds(subjectIds: readonly string[]): Promise<KnowledgeComponent[]> {
    return subjectIds.length === 0
      ? []
      : this.kcOrmRepository.find({
          where: { subjectId: In([...subjectIds]) },
          order: { orderIndex: 'ASC', name: 'ASC' },
        });
  }

  /** Các cặp (topic, topic tiên quyết) của những topic đã cho. */
  async findPrerequisiteLinks(
    kcIds: readonly string[],
  ): Promise<{ kcId: string; prereqKcId: string }[]> {
    if (kcIds.length === 0) return [];
    const rows = await this.dataSource.getRepository(KcPrerequisite).find({ where: { kcId: In([...kcIds]) } });
    return rows.map((r) => ({ kcId: r.kcId, prereqKcId: r.prereqKcId }));
  }

  /** Tối đa `perKc` đoạn tài liệu liên quan nhất của mỗi topic (theo relevance_score). */
  async findTopSegmentIds(kcIds: readonly string[], perKc: number): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (kcIds.length === 0) return result;
    const rows = await this.dataSource.query<{ kcId: string; segmentId: string }[]>(
      `SELECT t.kc_id AS "kcId", t.segment_id AS "segmentId" FROM (
         SELECT kc_id, segment_id,
                ROW_NUMBER() OVER (PARTITION BY kc_id ORDER BY relevance_score DESC) AS rn
           FROM segment_knowledge_components
          WHERE kc_id = ANY($1::uuid[])
       ) t
        WHERE t.rn <= $2
        ORDER BY t.kc_id, t.rn`,
      [[...kcIds], perKc],
    );
    for (const row of rows) {
      const list = result.get(row.kcId) ?? [];
      list.push(row.segmentId);
      result.set(row.kcId, list);
    }
    return result;
  }

  async save(kc: KnowledgeComponent): Promise<KnowledgeComponent> {
    return this.kcOrmRepository.save(kc);
  }

  /**
   * Creates a topic and the document that carries its file in ONE transaction, and returns the
   * document with its file record loaded. When the subject already has a topic with that name the
   * new one gets a " (n)" suffix; if two uploads race for the same name the unique index rejects
   * one of them and the whole transaction is retried.
   */
  async createTopicWithDocument(
    input: CreateTopicWithDocumentInput,
  ): Promise<Document> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.dataSource.transaction(async (manager) => {
          const existing = await manager.find(KnowledgeComponent, {
            select: { name: true },
            where: {
              subjectId: input.subjectId,
              name: Like(`${escapeLike(input.baseName)}%`),
            },
          });
          const taken = new Set(existing.map((kc) => kc.name));
          let name = input.baseName;
          let suffix = 2;
          while (taken.has(name)) {
            name = `${input.baseName} (${suffix})`;
            suffix += 1;
          }

          const row = await manager
            .createQueryBuilder(KnowledgeComponent, 'kc')
            .select('COALESCE(MAX(kc.orderIndex), -1)', 'max')
            .where('kc.subjectId = :subjectId', { subjectId: input.subjectId })
            .getRawOne<{ max: string }>();

          const kc = await manager.save(
            manager.create(KnowledgeComponent, {
              name,
              subjectId: input.subjectId,
              orderIndex: Number(row?.max ?? -1) + 1,
              createdBy: input.uploadedBy,
            }),
          );
          const document = await manager.save(
            manager.create(Document, {
              uploadedBy: input.uploadedBy,
              title: input.title,
              fileId: input.fileId,
              kcId: kc.id,
            }),
          );
          return manager.findOneOrFail(Document, {
            where: { id: document.id },
            relations: { file: true },
          });
        });
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  }
}
