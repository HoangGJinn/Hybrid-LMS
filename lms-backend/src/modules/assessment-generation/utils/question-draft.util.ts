import { isValidDifficulty, bloomForDifficulty } from '../constants/difficulty-scale.constant.js';
import { BloomLevel } from '../enums/bloom-level.enum.js';
import { QuestionType } from '../enums/question-type.enum.js';
import type { PdfGeneratedQuestion } from '../../../shared/gemini/schemas/pdf-question.schema.js';

export const OPTIONS_PER_QUESTION = 4;
const BLANK_PATTERN = /_{3,}/g;

export const countBlanks = (snippet: string): number => snippet.match(BLANK_PATTERN)?.length ?? 0;

/** Đúng 4 đáp án không rỗng, không trùng nhau, và đúng 1 đáp án đúng. Trả về lý do lỗi hoặc null. */
export const findOptionProblem = (options: readonly { text: string; isCorrect: boolean }[]): string | null => {
  if (options.length !== OPTIONS_PER_QUESTION) return `cần đúng ${OPTIONS_PER_QUESTION} đáp án`;
  if (options.some((o) => o.text.trim() === '')) return 'có đáp án rỗng';
  const texts = new Set(options.map((o) => o.text.trim().toLowerCase()));
  if (texts.size !== options.length) return 'có đáp án trùng nhau';
  if (options.filter((o) => o.isCorrect).length !== 1) return 'phải có đúng 1 đáp án đúng';
  return null;
};

export interface DraftOption {
  readonly text: string;
  readonly isCorrect: boolean;
}

export interface ValidDraft {
  readonly type: QuestionType;
  readonly difficulty: number;
  readonly bloom: BloomLevel;
  readonly stem: string;
  readonly codeSnippet: string | null;
  readonly codeLanguage: string | null;
  readonly options: readonly DraftOption[];
  readonly explanation: string;
  readonly distractorNotes: string | null;
  readonly pageFrom: number;
  readonly pageTo: number;
  readonly sourceQuote: string;
}

export type DraftCheck = { ok: true; draft: ValidDraft } | { ok: false; reason: string };

export const shuffle = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const TYPE_BY_SCHEMA: Readonly<Record<PdfGeneratedQuestion['type'], QuestionType>> = {
  MULTIPLE_CHOICE: QuestionType.MULTIPLE_CHOICE,
  CODE_FILL: QuestionType.CODE_FILL,
};

/**
 * Kiểm tra và chuẩn hoá một câu do Gemini sinh. Câu không đạt bị loại (kèm lý do), không làm hỏng cả lô.
 * Đáp án được xáo trộn vì mô hình hay đặt đáp án đúng ở vị trí đầu.
 */
export const checkGeneratedQuestion = (
  raw: PdfGeneratedQuestion,
  context: { pageCount: number; allowedTypes: readonly QuestionType[] },
  random: () => number = Math.random,
): DraftCheck => {
  const type = TYPE_BY_SCHEMA[raw.type];
  if (!context.allowedTypes.includes(type)) return { ok: false, reason: 'loại câu hỏi không được yêu cầu' };
  if (!isValidDifficulty(raw.difficulty)) return { ok: false, reason: 'độ khó ngoài thang 1-5' };
  const optionProblem = findOptionProblem(raw.options);
  if (optionProblem) return { ok: false, reason: optionProblem };
  if (raw.pageFrom > raw.pageTo || raw.pageTo > context.pageCount) {
    return { ok: false, reason: `trang nguồn ${raw.pageFrom}-${raw.pageTo} ngoài phạm vi ${context.pageCount} trang` };
  }
  const snippet = raw.codeSnippet.trim();
  if (type === QuestionType.CODE_FILL && countBlanks(snippet) !== 1) {
    return { ok: false, reason: 'đoạn code phải có đúng 1 chỗ trống ____' };
  }
  return {
    ok: true,
    draft: {
      type,
      difficulty: raw.difficulty,
      bloom: bloomForDifficulty(raw.difficulty, raw.bloom as BloomLevel),
      stem: raw.stem.trim(),
      codeSnippet: type === QuestionType.CODE_FILL ? snippet : null,
      codeLanguage: type === QuestionType.CODE_FILL ? raw.codeLanguage.trim().toLowerCase().slice(0, 30) || null : null,
      options: shuffle(
        raw.options.map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect })),
        random,
      ),
      explanation: raw.explanation.trim(),
      distractorNotes: raw.distractorNotes.trim() || null,
      pageFrom: raw.pageFrom,
      pageTo: raw.pageTo,
      sourceQuote: raw.sourceQuote.trim(),
    },
  };
};
