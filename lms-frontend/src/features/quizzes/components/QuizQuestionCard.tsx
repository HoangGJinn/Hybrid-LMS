import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@shared/components/ui/button';
import { cn } from '@shared/utils/cn';
import { useAnswerQuestion } from '../hooks/useAnswerQuestion';
import type { QuizQuestion } from '../types/quizzes.types';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * One practice question. The student picks an option, presses "Check answer" and gets the verdict and the
 * explanation right away; after that the question is locked.
 */
export const QuizQuestionCard = ({
  quizId,
  question,
  number,
  locked,
}: {
  quizId: string;
  question: QuizQuestion;
  number: number;
  /** True once the whole quiz is finished. */
  locked: boolean;
}) => {
  const answer = useAnswerQuestion(quizId);
  const [choice, setChoice] = useState<string | null>(null);
  const done = question.selectedOptionId !== null || locked;
  const skipped = locked && question.selectedOptionId === null;

  return (
    <li
      id={`question-${question.id}`}
      className={cn(
        'scroll-mt-20 list-none rounded-xl border bg-card p-5 shadow-sm',
        question.isCorrect === true && 'border-success/50',
        question.isCorrect === false && 'border-destructive/40',
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/15 px-2 text-sm font-semibold text-brand">
          {number}
        </span>
        <span className="text-xs text-muted-foreground">
          Level {question.difficulty}
        </span>
      </div>
      <p className="mb-3 mt-0 whitespace-pre-wrap font-medium leading-relaxed">
        {question.stem}
      </p>
      {question.codeSnippet && (
        <pre className="mb-3 overflow-x-auto rounded-md bg-muted p-3 text-sm">
          <code>{question.codeSnippet}</code>
        </pre>
      )}
      <div className="space-y-2" role="radiogroup" aria-label={`Question ${number}`}>
        {question.options.map((opt, i) => {
          const selected = done ? question.selectedOptionId === opt.id : choice === opt.id;
          const correct = done && opt.id === question.correctOptionId;
          const wrong = done && selected && !correct;
          return (
            <label
              key={opt.id}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-3 text-sm transition-colors',
                done ? 'cursor-default' : 'cursor-pointer hover:border-primary/60',
                selected && !done && 'border-primary bg-primary/10',
                correct && 'border-success bg-success/10',
                wrong && 'border-destructive bg-destructive/5',
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={question.id}
                disabled={done || answer.isPending}
                checked={selected}
                onChange={() => setChoice(opt.id)}
              />
              <span
                className={cn(
                  'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                  selected && !done && 'border-primary bg-primary text-primary-foreground',
                  correct && 'border-success bg-success text-white',
                  wrong && 'border-destructive bg-destructive text-white',
                )}
              >
                {LETTERS[i] ?? i + 1}
              </span>
              <span className="flex-1">{opt.text}</span>
              {correct && <CheckCircle2 className="h-4 w-4 text-success" />}
              {wrong && <XCircle className="h-4 w-4 text-destructive" />}
            </label>
          );
        })}
      </div>

      {!done && (
        <div className="mt-4 flex items-center gap-3">
          <Button
            size="sm"
            disabled={choice === null || answer.isPending}
            onClick={() =>
              choice && answer.mutate({ questionId: question.id, optionId: choice })
            }
          >
            {answer.isPending ? 'Checking…' : 'Check answer'}
          </Button>
          {answer.isError && (
            <span className="text-sm text-destructive">
              Could not check this answer. Please try again.
            </span>
          )}
        </div>
      )}

      {done && (
        <div
          className={cn(
            'mt-4 rounded-lg p-3 text-sm',
            question.isCorrect ? 'bg-success/10' : 'bg-muted',
          )}
        >
          <p
            className={cn(
              'm-0 font-semibold',
              question.isCorrect ? 'text-success' : 'text-destructive',
            )}
          >
            {question.isCorrect ? 'Correct!' : skipped ? 'Skipped' : 'Not quite'}
          </p>
          {question.explanation && (
            <p className="mb-0 mt-1 text-muted-foreground">{question.explanation}</p>
          )}
        </div>
      )}
    </li>
  );
};