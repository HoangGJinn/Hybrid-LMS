import type { GenerationJob } from '../entities/generation-job.entity.js';
import type { Question } from '../entities/question.entity.js';
import type { BloomLevel } from '../enums/bloom-level.enum.js';
import type { GenerationJobStatus } from '../enums/generation-job-status.enum.js';
import type { QuestionStatus } from '../enums/question-status.enum.js';
import type { QuestionType } from '../enums/question-type.enum.js';

export class GenerationJobView {
  constructor(
    readonly id: string,
    readonly status: GenerationJobStatus,
    readonly classId: string | null,
    readonly documentId: string | null,
    readonly numQuestions: number | null,
    readonly createdCount: number | null,
    readonly skippedCount: number | null,
    readonly needsAttention: boolean,
    readonly error: string | null,
    readonly createdAt: Date,
    readonly finishedAt: Date | null,
  ) {}

  static from(job: GenerationJob): GenerationJobView {
    const payload = job.payload ?? {};
    const config = job.methodConfig ?? {};
    return new GenerationJobView(
      job.id,
      job.status,
      payload.classId ?? null,
      payload.documentId ?? null,
      config.numQuestions ?? null,
      payload.result?.created ?? null,
      payload.result?.skipped ?? null,
      job.needsAttention,
      job.error,
      job.createdAt,
      job.finishedAt,
    );
  }
}

export interface QuestionOptionView {
  readonly id: string;
  readonly text: string;
  readonly isCorrect: boolean;
  readonly orderIndex: number;
}

export class QuestionDraftView {
  constructor(
    readonly id: string,
    readonly kcId: string,
    readonly jobId: string | null,
    readonly status: QuestionStatus,
    readonly type: QuestionType,
    readonly difficulty: number,
    readonly bloom: BloomLevel | null,
    readonly stem: string,
    readonly codeSnippet: string | null,
    readonly codeLanguage: string | null,
    readonly options: readonly QuestionOptionView[],
    readonly explanation: string | null,
    readonly distractorNotes: string | null,
    readonly sourcePageFrom: number | null,
    readonly sourcePageTo: number | null,
    readonly sourceQuote: string | null,
    readonly isEdited: boolean,
    readonly createdAt: Date,
    readonly documentId: string | null = null,
    readonly kcName: string | null = null,
  ) {}

  static from(q: Question): QuestionDraftView {
    return new QuestionDraftView(
      q.id,
      q.kcId,
      q.generationJobId,
      q.status,
      q.questionType,
      q.difficulty,
      q.bloom,
      q.stem,
      q.codeSnippet,
      q.codeLanguage,
      [...(q.options ?? [])]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((o) => ({ id: o.id, text: o.optionText, isCorrect: o.isCorrect, orderIndex: o.orderIndex })),
      q.explanation,
      q.distractorNotes,
      q.sourceSegment?.pageFrom ?? null,
      q.sourceSegment?.pageTo ?? null,
      q.sourceQuote,
      q.isEdited,
      q.createdAt,
      q.sourceSegment?.documentId ?? null,
      q.knowledgeComponent?.name ?? null,
    );
  }
}
