import { describe, expect, it } from 'vitest';
import type { PdfGeneratedQuestion } from '../../../shared/gemini/schemas/pdf-question.schema.js';
import { QuestionType } from '../enums/question-type.enum.js';
import { buildGenerationPlan } from './generation-prompt.util.js';
import { checkGeneratedQuestion, countBlanks, shuffle } from './question-draft.util.js';

const mcq = (over: Partial<PdfGeneratedQuestion> = {}): PdfGeneratedQuestion => ({
  type: 'MULTIPLE_CHOICE',
  difficulty: 3,
  bloom: 'understand',
  stem: 'Phụ thuộc hàm là gì?',
  codeSnippet: '',
  codeLanguage: '',
  options: [
    { text: 'A', isCorrect: false },
    { text: 'B', isCorrect: true },
    { text: 'C', isCorrect: false },
    { text: 'D', isCorrect: false },
  ],
  explanation: 'Vì B.',
  distractorNotes: '',
  pageFrom: 2,
  pageTo: 3,
  sourceQuote: 'trích dẫn',
  ...over,
});

const ctx = { pageCount: 10, allowedTypes: [QuestionType.MULTIPLE_CHOICE, QuestionType.CODE_FILL] };

describe('checkGeneratedQuestion', () => {
  it('accepts a valid multiple-choice question and keeps exactly one correct option', () => {
    const result = checkGeneratedQuestion(mcq(), ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.draft.options.filter((o) => o.isCorrect)).toHaveLength(1);
      expect(result.draft.codeSnippet).toBeNull();
    }
  });

  it('rejects pages outside the file', () => {
    expect(checkGeneratedQuestion(mcq({ pageTo: 11 }), ctx).ok).toBe(false);
    expect(checkGeneratedQuestion(mcq({ pageFrom: 5, pageTo: 4 }), ctx).ok).toBe(false);
  });

  it('rejects two correct options or duplicated options', () => {
    const two = mcq({
      options: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: true },
        { text: 'C', isCorrect: false },
        { text: 'D', isCorrect: false },
      ],
    });
    expect(checkGeneratedQuestion(two, ctx).ok).toBe(false);
    const dup = mcq({
      options: [
        { text: 'A', isCorrect: true },
        { text: 'a', isCorrect: false },
        { text: 'C', isCorrect: false },
        { text: 'D', isCorrect: false },
      ],
    });
    expect(checkGeneratedQuestion(dup, ctx).ok).toBe(false);
  });

  it('requires exactly one blank in a code-fill question', () => {
    const base = { type: 'CODE_FILL' as const, codeLanguage: 'java' };
    expect(checkGeneratedQuestion(mcq({ ...base, codeSnippet: 'for (int i = 0; i < ____; i++) {}' }), ctx).ok).toBe(true);
    expect(checkGeneratedQuestion(mcq({ ...base, codeSnippet: 'int x = 1;' }), ctx).ok).toBe(false);
    expect(checkGeneratedQuestion(mcq({ ...base, codeSnippet: '____ = ____;' }), ctx).ok).toBe(false);
  });

  it('rejects a type that was not requested', () => {
    const onlyMcq = { ...ctx, allowedTypes: [QuestionType.MULTIPLE_CHOICE] };
    expect(checkGeneratedQuestion(mcq({ type: 'CODE_FILL', codeSnippet: 'x = ____' }), onlyMcq).ok).toBe(false);
  });

  it('forces Bloom to match the difficulty', () => {
    const result = checkGeneratedQuestion(mcq({ difficulty: 5, bloom: 'remember' }), ctx);
    expect(result.ok && result.draft.bloom).toBe('analyze');
  });
});

describe('helpers', () => {
  it('counts blanks', () => {
    expect(countBlanks('a ____ b ____')).toBe(2);
    expect(countBlanks('a __ b')).toBe(0);
  });

  it('shuffle keeps all items', () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });

  it('plan cycles through every type and difficulty combination', () => {
    const plan = buildGenerationPlan(4, [QuestionType.MULTIPLE_CHOICE, QuestionType.CODE_FILL], [1, 5]);
    expect(plan).toHaveLength(4);
    expect(new Set(plan.map((p) => `${p.type}-${p.difficulty}`)).size).toBe(4);
  });
});
