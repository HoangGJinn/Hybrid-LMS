import type { QuestionType } from '../types/ai-generate.types';

const BLANK_PATTERN = /_{3,}/g;

export const countBlanks = (snippet: string): number => snippet.match(BLANK_PATTERN)?.length ?? 0;

interface EditableDraft {
  type: QuestionType;
  stem: string;
  codeSnippet: string;
  options: { text: string; isCorrect: boolean }[];
}

/** Same rules the backend enforces on approve, so the lecturer sees the problem before sending. */
export const findDraftProblem = (draft: EditableDraft): string | null => {
  if (draft.stem.trim().length < 5) return 'The question text is too short.';
  if (draft.options.length !== 4) return 'A question needs exactly 4 options.';
  if (draft.options.some((o) => o.text.trim() === '')) return 'Options cannot be empty.';
  const texts = new Set(draft.options.map((o) => o.text.trim().toLowerCase()));
  if (texts.size !== draft.options.length) return 'Options must be different from each other.';
  if (draft.options.filter((o) => o.isCorrect).length !== 1) return 'Mark exactly one correct option.';
  if (draft.type === 'code_fill' && countBlanks(draft.codeSnippet) !== 1) {
    return 'The code needs exactly one blank, written as ____.';
  }
  return null;
};
