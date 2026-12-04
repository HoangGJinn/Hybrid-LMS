import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Target } from 'lucide-react';
import { Button } from '@shared/components/ui/button';
import { useStartReview } from '../hooks/useStartReview';

const COUNTS = [5, 10, 15, 20, 30];
const DEFAULT_COUNT = 10;

const errorText = (error: unknown): string =>
  error instanceof Error && error.message
    ? error.message
    : 'Could not start the review. The class needs at least 5 approved questions.';

/**
 * Mixed review of the whole class. Questions you have not answered (or got wrong) come first,
 * the difficulty follows your mastery of each topic, and weaker topics get more questions.
 */
export const ReviewPanel = ({ classId }: { classId: string }) => {
  const navigate = useNavigate();
  const start = useStartReview();
  const [count, setCount] = useState(DEFAULT_COUNT);

  const handleStart = () =>
    start.mutate(
      { classId, numQuestions: count },
      { onSuccess: (quiz) => navigate(`/student/courses/${classId}/quizzes/${quiz.id}`) },
    );

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/10 p-4">
      <div className="flex min-w-[220px] flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/25 text-brand">
          <Target className="h-5 w-5" />
        </span>
        <div>
          <h2 className="m-0 text-base font-semibold">Mixed review</h2>
          <p className="m-0 mt-0.5 text-sm text-muted-foreground">
            Questions from every topic of this class, with more from the topics you know least.
          </p>
          {start.isError && (
            <p role="alert" className="m-0 mt-2 text-sm text-destructive">
              {errorText(start.error)}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Questions
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            disabled={start.isPending}
            className="h-9 rounded-md border bg-card px-2 text-sm text-foreground"
          >
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={handleStart} disabled={start.isPending}>
          {start.isPending ? 'Preparing…' : 'Start review'}
        </Button>
      </div>
    </section>
  );
};