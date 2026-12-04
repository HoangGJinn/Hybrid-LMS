import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Like, QueryFailedError, Repository } from 'typeorm';
import { Document } from '../entities/document.entity.js';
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
          for (let n = 2; taken.has(name); n++) {
            name = `${input.baseName} (${n})`;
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
