import { describe, expect, it } from 'vitest';
import { countBlanks, findDraftProblem } from './draft-validation';

const options = (correct: number) =>
  ['A', 'B', 'C', 'D'].map((text, i) => ({ text, isCorrect: i === correct }));

describe('findDraftProblem', () => {
  it('accepts a valid multiple-choice draft', () => {
    expect(findDraftProblem({ type: 'multiple_choice', stem: 'What is a key?', codeSnippet: '', options: options(1) })).toBeNull();
  });

  it('rejects zero or two correct options', () => {
    const none = options(0).map((o) => ({ ...o, isCorrect: false }));
    expect(findDraftProblem({ type: 'multiple_choice', stem: 'What is a key?', codeSnippet: '', options: none })).not.toBeNull();
    const two = options(0).map((o, i) => ({ ...o, isCorrect: i < 2 }));
    expect(findDraftProblem({ type: 'multiple_choice', stem: 'What is a key?', codeSnippet: '', options: two })).not.toBeNull();
  });

  it('requires exactly one blank for code fill', () => {
    const base = { type: 'code_fill' as const, stem: 'Fill the blank', options: options(0) };
    expect(findDraftProblem({ ...base, codeSnippet: 'for (i = 0; i < ____; i++)' })).toBeNull();
    expect(findDraftProblem({ ...base, codeSnippet: 'no blank' })).not.toBeNull();
    expect(countBlanks('____ and ____')).toBe(2);
  });
});
