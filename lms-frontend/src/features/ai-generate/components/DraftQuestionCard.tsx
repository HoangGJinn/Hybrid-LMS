import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@shared/components/ui/button';
import { Input } from '@shared/components/ui/input';
import { Card } from '@shared/components/ui/card';
import { cn } from '@shared/utils/cn';
import { DIFFICULTY_SCALE, QUESTION_TYPE_LABEL } from '../utils/difficulty-scale';
import type { DraftQuestion, ReviewDecision, UpdateQuestionRequest } from '../types/ai-generate.types';
import { findDraftProblem } from '../utils/draft-validation';

/** Unsaved edits of one card, reported so a bulk action can save them first. */
export interface PendingEdit {
  changes: UpdateQuestionRequest;
  /** Why the edited question is not valid yet, or null. */
  problem: string | null;
}

interface Props {
  question: DraftQuestion;
  index: number;
  busy: boolean;
  /** Resolves true when the changes were stored. */
  onSave: (changes: UpdateQuestionRequest) => Promise<boolean>;
  /** Omit for a question that is already in the bank: it can only be edited then. */
  onReview?: (decision: ReviewDecision) => Promise<void>;
  /** Called with the unsaved edits (or null when there are none) and with null on unmount. */
  onEditsChange?: (id: string, edit: PendingEdit | null) => void;
}

const pagesLabel = (from: number | null, to: number | null): string | null => {
  if (from === null || to === null) return null;
  return from === to ? `page ${from}` : `pages ${from}–${to}`;
};

/** One generated question: editable, shows where in the PDF it came from, and can be approved or rejected. */
export const DraftQuestionCard = ({ question, index, busy, onSave, onReview, onEditsChange }: Props) => {
  const [stem, setStem] = useState(question.stem);
  const [code, setCode] = useState(question.codeSnippet ?? '');
  const [explanation, setExplanation] = useState(question.explanation ?? '');
  const [difficulty, setDifficulty] = useState(question.difficulty);
  const [options, setOptions] = useState(question.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })));

  const original = question.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect }));
  const changes: UpdateQuestionRequest = {
    ...(stem !== question.stem && { stem }),
    ...(code !== (question.codeSnippet ?? '') && { codeSnippet: code }),
    ...(explanation !== (question.explanation ?? '') && { explanation }),
    ...(difficulty !== question.difficulty && { difficulty }),
    ...(JSON.stringify(options) !== JSON.stringify(original) && { options }),
  };
  const isDirty = Object.keys(changes).length > 0;
  const problem = findDraftProblem({ type: question.type, stem, codeSnippet: code, options });
  const pages = pagesLabel(question.sourcePageFrom, question.sourcePageTo);
  const scale = DIFFICULTY_SCALE.find((d) => d.level === difficulty);

  const changesKey = JSON.stringify(changes);
  useEffect(() => {
    onEditsChange?.(question.id, isDirty ? { changes, problem } : null);
    // `changes` is rebuilt every render; `changesKey` stands in for its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, changesKey, problem, isDirty]);
  useEffect(() => () => onEditsChange?.(question.id, null), [question.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => onSave(changes);
  const approve = async () => {
    if (!onReview) return;
    if (isDirty && !(await onSave(changes))) return;
    await onReview('approve');
  };

  return (
    <Card
      title={`Question ${index + 1}`}
      actions={
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary/25 px-2 py-0.5 text-brand">{QUESTION_TYPE_LABEL[question.type]}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
            Level {difficulty}
            {scale ? ` · ${scale.bloom}` : ''}
          </span>
          {question.isEdited && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">edited</span>}
        </div>
      }
    >
      <textarea
        aria-label="Question text"
        rows={2}
        value={stem}
        onChange={(e) => setStem(e.target.value)}
        className="mb-3 w-full rounded-md border bg-background p-2 text-sm"
      />
      {question.type === 'code_fill' && (
        <textarea
          aria-label="Code with one blank"
          rows={Math.min(10, Math.max(3, code.split('\n').length))}
          value={code}
          spellCheck={false}
          onChange={(e) => setCode(e.target.value)}
          className="mb-3 w-full rounded-md border bg-muted/40 p-2 font-mono text-xs"
        />
      )}
      <div className="space-y-2">
        {options.map((option, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="radio"
              name={`correct-${question.id}`}
              aria-label={`Mark option ${i + 1} correct`}
              checked={option.isCorrect}
              onChange={() => setOptions((all) => all.map((o, k) => ({ ...o, isCorrect: k === i })))}
            />
            <Input
              aria-label={`Option ${i + 1}`}
              value={option.text}
              onChange={(e) => setOptions((all) => all.map((o, k) => (k === i ? { ...o, text: e.target.value } : o)))}
              className={cn('h-9', option.isCorrect && 'border-success', question.type === 'code_fill' && 'font-mono text-xs')}
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Difficulty</span>
        {DIFFICULTY_SCALE.map((d) => (
          <button
            key={d.level}
            type="button"
            title={`${d.bloom}: ${d.form}`}
            onClick={() => setDifficulty(d.level)}
            className={cn(
              'h-7 w-7 rounded-md border text-xs',
              difficulty === d.level ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
            )}
          >
            {d.level}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Explanation"
        rows={2}
        value={explanation}
        onChange={(e) => setExplanation(e.target.value)}
        className="mt-3 w-full rounded-md border bg-background p-2 text-xs"
      />
      {(pages || question.sourceQuote) && (
        <p className="m-0 mt-3 text-xs text-muted-foreground">
          Source{pages ? `: ${pages}` : ''}
          {question.sourceQuote ? ` — “${question.sourceQuote}”` : ''}
        </p>
      )}
      {problem && <p className="m-0 mt-2 text-xs text-destructive">{problem}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {onReview && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void onReview('reject')}>
            <X className="mr-1 h-4 w-4" />
            Reject
          </Button>
        )}
        {isDirty && (
          <Button variant="outline" size="sm" disabled={busy || problem !== null} onClick={() => void save()}>
            Save changes
          </Button>
        )}
        {onReview && (
          <Button size="sm" disabled={busy || problem !== null} onClick={() => void approve()}>
            <Check className="mr-1 h-4 w-4" />
            Approve
          </Button>
        )}
      </div>
    </Card>
  );
};