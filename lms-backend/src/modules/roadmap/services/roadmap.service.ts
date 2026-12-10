import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { GeminiDataPolicyError, GeminiQuotaExhaustedError } from '../../../shared/gemini/gemini.errors.js';
import { GeminiQueueService } from '../../../shared/gemini/gemini-queue.service.js';
import type { GeneratedRoadmap } from '../../../shared/gemini/schemas/roadmap.schema.js';
import { AcademicFacade } from '../../academic/facades/academic.facade.js';
import { QuestionBankFacade } from '../../assessment-generation/facades/question-bank.facade.js';
import { DocumentFacade } from '../../document/facades/document.facade.js';
import { MasteryFacade } from '../../mastery/facades/mastery.facade.js';
import { LearningRoadmap } from '../entities/learning-roadmap.entity.js';
import { RoadmapItem } from '../entities/roadmap-item.entity.js';
import type { RoadmapItemStatus } from '../enums/roadmap-item-status.enum.js';
import { DEFAULT_HORIZON_DAYS, type RoadmapTopic } from '../types/roadmap-topic.type.js';
import type { SubjectRoadmapView } from '../types/roadmap-views.type.js';
import { normalizeRoadmap, type RoadmapDraft } from '../utils/roadmap-normalize.util.js';
import { buildRoadmapPrompt } from '../utils/roadmap-prompt.util.js';
import { pickRoadmapTopics, preferFeedbackSegments, toRoadmapTopic } from '../utils/roadmap-topic.util.js';
import { dateOnly, toRoadmapView } from '../utils/roadmap-view.util.js';

/** Chống bấm liên tục: mỗi (sinh viên, môn) chỉ được sinh lại sau khoảng này. */
export const MIN_REGENERATE_INTERVAL_MS = 60_000;

interface EnrolledSubject {
  readonly subjectId: string;
  readonly subjectCode: string;
  readonly subjectName: string;
}

/**
 * Luồng: mastery của sinh viên theo từng topic của môn → prompt → Gemini (hàng đợi) → làm sạch → lưu một phiên bản mới.
 * Các phiên bản cũ được giữ lại; giao diện luôn hiển thị phiên bản mới nhất của mỗi môn.
 */
@Injectable()
export class RoadmapService {
  private readonly logger = new Logger(RoadmapService.name);
  private readonly inFlight = new Set<string>();

  constructor(
    @InjectRepository(LearningRoadmap) private readonly roadmaps: Repository<LearningRoadmap>,
    @InjectRepository(RoadmapItem) private readonly items: Repository<RoadmapItem>,
    private readonly dataSource: DataSource,
    private readonly academic: AcademicFacade,
    private readonly documents: DocumentFacade,
    private readonly mastery: MasteryFacade,
    private readonly questionBank: QuestionBankFacade,
    @Optional() private readonly geminiQueue?: GeminiQueueService,
  ) {}

  /** Mỗi môn sinh viên đang học: mastery từng topic và lộ trình mới nhất. */
  async listMine(studentId: string): Promise<SubjectRoadmapView[]> {
    return this.buildViews(studentId, await this.enrolledSubjects(studentId));
  }

  async generate(
    studentId: string,
    subjectId: string,
    horizonDays: number = DEFAULT_HORIZON_DAYS,
  ): Promise<SubjectRoadmapView> {
    if (!this.geminiQueue) {
      throw new ServiceUnavailableException('Tích hợp Gemini chưa được bật (thiếu GEMINI_API_KEY)');
    }
    const subject = (await this.enrolledSubjects(studentId)).find((s) => s.subjectId === subjectId);
    if (!subject) throw new NotFoundException('Bạn chưa tham gia lớp nào của môn học này');

    const key = `${studentId}:${subjectId}`;
    if (this.inFlight.has(key)) {
      throw new ConflictException('Lộ trình của môn này đang được tạo, vui lòng đợi trong giây lát');
    }
    this.inFlight.add(key);
    try {
      await this.assertNotTooSoon(studentId, subjectId);
      const allTopics = await this.loadTopics(studentId, subjectId);
      if (allTopics.length === 0) {
        throw new BadRequestException('Môn học này chưa có topic nào để lập lộ trình');
      }
      // Chỉ lập lộ trình cho topic đã có ngân hàng câu hỏi: topic chưa có câu nào thì không có gì để luyện tập.
      const plannable = allTopics.filter((t) => t.questionCount > 0);
      if (plannable.length === 0) {
        throw new BadRequestException(
          'Chưa topic nào của môn này có ngân hàng câu hỏi (cần ít nhất một câu hỏi đã duyệt) nên chưa thể lập lộ trình',
        );
      }
      const topics = pickRoadmapTopics(plannable);
      const today = new Date();
      const generated = await this.callGemini(
        buildRoadmapPrompt({
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectName,
          today: dateOnly(today) ?? '',
          horizonDays,
          topics,
        }),
      );
      const draft = normalizeRoadmap(generated, topics, today, horizonDays);
      const defaultSegments = await this.documents.getTopSegmentIds(draft.items.map((i) => i.kcId));
      const segments = preferFeedbackSegments(defaultSegments, topics);
      await this.persist(studentId, subject, allTopics, draft, segments);
    } finally {
      this.inFlight.delete(key);
    }
    const [view] = await this.buildViews(studentId, [subject]);
    return view;
  }

  async updateItemStatus(
    studentId: string,
    itemId: string,
    status: RoadmapItemStatus,
  ): Promise<{ id: string; status: RoadmapItemStatus }> {
    const item = await this.items.findOne({ where: { id: itemId }, relations: { roadmap: true } });
    if (!item || item.roadmap.studentId !== studentId) throw new NotFoundException('Roadmap item not found');
    await this.items.update({ id: itemId }, { status });
    return { id: itemId, status };
  }

  private async enrolledSubjects(studentId: string): Promise<EnrolledSubject[]> {
    const classes = await this.academic.getClassesByStudent(studentId);
    const bySubject = new Map<string, EnrolledSubject>();
    for (const cls of classes) {
      bySubject.set(cls.subjectId, {
        subjectId: cls.subjectId,
        subjectCode: cls.subjectCode,
        subjectName: cls.subjectName,
      });
    }
    return [...bySubject.values()].sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }

  private async loadTopics(studentId: string, subjectId: string): Promise<RoadmapTopic[]> {
    const topics = await this.documents.getSubjectTopics([subjectId]);
    const kcIds = topics.map((t) => t.kcId);
    const [mastery, bank, feedback] = await Promise.all([
      this.mastery.getMasteryByKc(studentId, kcIds),
      this.questionBank.countApprovedByKc(kcIds),
      this.mastery.getLatestFeedbackByKc(studentId, kcIds),
    ]);
    return topics.map((t) => toRoadmapTopic(t, mastery.get(t.kcId), bank.get(t.kcId) ?? 0, feedback.get(t.kcId)));
  }

  private async assertNotTooSoon(studentId: string, subjectId: string): Promise<void> {
    const latest = await this.roadmaps.findOne({
      where: { studentId, subjectId },
      order: { version: 'DESC' },
    });
    if (!latest) return;
    const waitMs = MIN_REGENERATE_INTERVAL_MS - (Date.now() - latest.createdAt.getTime());
    if (waitMs > 0) {
      throw new HttpException(
        `Lộ trình vừa được tạo, vui lòng thử lại sau ${Math.ceil(waitMs / 1000)} giây`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async callGemini(prompt: string): Promise<GeneratedRoadmap> {
    try {
      return await this.geminiQueue!.run('roadmap', prompt);
    } catch (err) {
      if (err instanceof GeminiQuotaExhaustedError) {
        throw new HttpException(err.message, HttpStatus.TOO_MANY_REQUESTS);
      }
      if (err instanceof GeminiDataPolicyError) throw new ServiceUnavailableException(err.message);
      this.logger.error(`Sinh lộ trình thất bại: ${(err as Error).message}`);
      throw new BadGatewayException('Chưa tạo được lộ trình lúc này, vui lòng thử lại sau ít phút');
    }
  }

  private async persist(
    studentId: string,
    subject: EnrolledSubject,
    allTopics: readonly RoadmapTopic[],
    draft: RoadmapDraft,
    segments: ReadonlyMap<string, string[]>,
  ): Promise<void> {
    const basedOnMastery: Record<string, number> = {};
    for (const t of allTopics) if (t.pMastery !== null) basedOnMastery[t.kcId] = t.pMastery;

    await this.dataSource.transaction(async (manager) => {
      const row = await manager
        .createQueryBuilder(LearningRoadmap, 'r')
        .select('COALESCE(MAX(r.version), 0)', 'max')
        .where('r.studentId = :studentId AND r.subjectId = :subjectId', { studentId, subjectId: subject.subjectId })
        .getRawOne<{ max: string }>();
      const roadmap = await manager.save(
        manager.create(LearningRoadmap, {
          studentId,
          subjectId: subject.subjectId,
          title: `Lộ trình học ${subject.subjectName}`,
          version: Number(row?.max ?? 0) + 1,
          summary: draft.summary,
          basedOnMastery,
        }),
      );
      await manager.insert(
        RoadmapItem,
        draft.items.map((item) => ({
          roadmapId: roadmap.id,
          kcId: item.kcId,
          reason: item.reason,
          priorityScore: item.priorityScore,
          dueDate: item.dueDate,
          action: item.action,
          orderIndex: item.orderIndex,
          segmentIds: segments.get(item.kcId) ?? [],
          targetDifficulty: item.targetDifficulty,
          estMinutes: item.estMinutes,
          milestone: item.milestone,
          activities: item.activities,
        })),
      );
    });
  }

  private async buildViews(studentId: string, subjects: readonly EnrolledSubject[]): Promise<SubjectRoadmapView[]> {
    if (subjects.length === 0) return [];
    const subjectIds = subjects.map((s) => s.subjectId);
    const subjectTopics = await this.documents.getSubjectTopics(subjectIds);
    const allKcIds = subjectTopics.map((t) => t.kcId);
    const [mastery, bank] = await Promise.all([
      this.mastery.getMasteryByKc(studentId, allKcIds),
      this.questionBank.countApprovedByKc(allKcIds),
    ]);
    const latest = await this.latestRoadmaps(studentId, subjectIds);
    const items = latest.size
      ? await this.items.find({
          where: { roadmapId: In([...latest.values()].map((r) => r.id)) },
          relations: { knowledgeComponent: true },
          order: { orderIndex: 'ASC' },
        })
      : [];

    return subjects.map((subject) => {
      const topics = subjectTopics
        .filter((t) => t.subjectId === subject.subjectId)
        .map((t) => toRoadmapTopic(t, mastery.get(t.kcId), bank.get(t.kcId) ?? 0));
      const practised = topics.filter((t) => t.pMastery !== null);
      const current = new Map(practised.map((t) => [t.kcId, t.pMastery ?? 0]));
      const roadmap = latest.get(subject.subjectId);
      return {
        subjectId: subject.subjectId,
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        topicCount: topics.length,
        plannableTopicCount: topics.filter((t) => t.questionCount > 0).length,
        practisedCount: practised.length,
        averageMastery: practised.length
          ? practised.reduce((sum, t) => sum + (t.pMastery ?? 0), 0) / practised.length
          : null,
        topics: topics.map((t) => ({
          kcId: t.kcId,
          name: t.name,
          pMastery: t.pMastery,
          attemptsCount: t.attemptsCount,
          level: t.level,
          questionCount: t.questionCount,
        })),
        roadmap: roadmap
          ? toRoadmapView(
              roadmap,
              items.filter((i) => i.roadmapId === roadmap.id),
              current,
            )
          : null,
      };
    });
  }

  private async latestRoadmaps(studentId: string, subjectIds: readonly string[]): Promise<Map<string, LearningRoadmap>> {
    const rows = await this.roadmaps.find({
      where: { studentId, subjectId: In([...subjectIds]) },
      order: { version: 'DESC', createdAt: 'DESC' },
    });
    const latest = new Map<string, LearningRoadmap>();
    for (const row of rows) if (!latest.has(row.subjectId)) latest.set(row.subjectId, row);
    return latest;
  }
}
