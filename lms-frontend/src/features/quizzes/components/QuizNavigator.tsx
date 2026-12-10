import { Button } from '@shared/components/ui/button';
import { cn } from '@shared/utils/cn';
import type { QuizSession } from '../types/quizzes.types';

/** Right-hand panel: progress, a numbered grid to jump to any question, and the finish button. */
export const QuizNavigator = ({
  quiz,
  currentPage,
  pageSize,
  finished,
  isFinishing,
  isFinishError,
  onSelect,
  onFinish,
}: {
  quiz: QuizSession;
  currentPage: number;
  pageSize: number;
  finished: boolean;
  isFinishing: boolean;
  isFinishError: boolean;
  onSelect: (index: number) => void;
  onFinish: () => void;
}) => {
  const total = quiz.questions.length;
  const unanswered = total - quiz.answeredCount;
  const percent = total === 0 ? 0 : Math.round((quiz.answeredCount / total) * 100);

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm lg:sticky lg:top-4">
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-semibold">Progress</span>
        <span className="text-muted-foreground">
          {quiz.answeredCount}/{total} answered
        </span>
      </div>
      <div className="mb-1 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">
        {quiz.correctCount} correct so far
      </p>

      <p className="mb-2 mt-0 text-sm font-semibold">Questions</p>
      <div className="grid grid-cols-5 gap-2">
        {quiz.questions.map((q, i) => {
          const onPage = Math.floor(i / pageSize) === currentPage;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`Go to question ${i + 1}`}
              className={cn(
                'h-9 rounded-md border text-sm font-medium transition-colors',
                q.isCorrect === true && 'border-success bg-success/15 text-success',
                q.isCorrect === false && 'border-destructive bg-destructive/10 text-destructive',
                q.isCorrect === null && 'bg-background text-foreground hover:border-primary',
                onPage && 'ring-2 ring-primary/50',
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <ul className="mx-0 mb-4 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground">
        <li className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-success" /> Correct</li>
        <li className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-destructive" /> Wrong</li>
        <li className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border" /> Not done</li>
      </ul>

      {!finished && (
        <>
          <Button
            className="w-full"
            disabled={isFinishing || quiz.answeredCount === 0}
            onClick={onFinish}
          >
            {isFinishing
              ? 'Finishing…'
              : unanswered > 0
                ? `Finish (${unanswered} unanswered)`
                : 'Finish quiz'}
          </Button>
          {isFinishError && (
            <p className="mb-0 mt-2 text-sm text-destructive">
              Could not finish the quiz. Please try again.
            </p>
          )}
        </>
      )}
    </div>
  );
};
