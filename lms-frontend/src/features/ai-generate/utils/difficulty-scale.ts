import type { QuestionType } from '../types/ai-generate.types';

export const MAX_QUESTIONS_PER_JOB = 20;

/** Mirrors the backend scale (difficulty-scale.constant.ts): the level decides the Bloom level and the question form. */
export const DIFFICULTY_SCALE = [
  { level: 1, bloom: 'Remember', form: 'Recognise a definition or term' },
  { level: 2, bloom: 'Remember, understand', form: 'Tell similar concepts apart' },
  { level: 3, bloom: 'Understand', form: 'Explain, compare, reason directly' },
  { level: 4, bloom: 'Apply', form: 'Apply to a concrete situation' },
  { level: 5, bloom: 'Analyze', form: 'Complex multi-step case, choose the best option' },
] as const;

export const QUESTION_TYPE_LABEL: Readonly<Record<QuestionType, string>> = {
  multiple_choice: 'Multiple choice',
  code_fill: 'Code fill-in-the-blank',
};

export const QUESTION_TYPES: readonly QuestionType[] = ['multiple_choice', 'code_fill'];
