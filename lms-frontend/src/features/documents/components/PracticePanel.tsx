import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Sparkles } from 'lucide-react';
import {
  usePracticeInfo,
  useStartQuiz,
  type PracticeInfo,
} from '@features/quizzes';
import { Button } from '@shared/components/ui/button';
import { StatusBadge } from '@shared/components/ui/badge';
import { cn } from '@shared/utils/cn';

const PRESET_SIZES = [5, 10, 20];

/** Question counts the student can pick: presets that fit, plus "all questions" up to the cap. */
const sizeChoices = (info: PracticeInfo): number[] => {
  const cap = Math.min(info.availableQuestions, info.maxQuestions);
  return [...new Set([...PRESET_SIZES.filter((n) => n < cap), cap])].filter(
    (n) => n >= info.minQuestions,
  );
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Practice quiz of one document: pick a length, start, and see the previous attempts. */
export const PracticePanel = ({
  classId,
  documentId,
}: {
  classId: string;
  documentId: string;
}) => {
  const courseBase = `/student/courses/${classId}`;
  const navigate = useNavigate();
  const info = usePracticeInfo(classId, documentId);
  const startQuiz = useStartQuiz();
  const [picked, setPicked] = useState<number | null>(null);

  const handleStart = (numQuestions: number) =>
    startQuiz.mutate(
      { classId, documentId, numQuestions },
      { onSuccess: (quiz) => navigate(`${courseBase}/quizzes/${quiz.id}`) },
    );

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-2 flex items-center gap-2 font-semibold">
        <Sparkles className="h-4 w-4 text-brand" />
        Practice
      </div>
      <p className="mt-0 text-sm text-muted-foreground">
        Check your understanding with questions from this document.
      </p>
      {info.isPending ? (
        <p className="m-0 text-sm text-muted-foreground">Loading…</p>
      ) : info.isError ? (
        // Practice is secondary: if it fails to load, the document must still open.
        <p className="m-0 text-sm text-muted-foreground">
          Practice is unavailable right now.
        </p>
      ) : info.data.availableQuestions < info.data.minQuestions ? (
        <p className="m-0 text-sm text-muted-foreground">
          Not enough questions yet ({info.data.availableQuestions} of{' '}
          {info.data.minQuestions} needed). Your lecturer is still preparing
          them.
        </p>
      ) : (
        <PracticeStart
          info={info.data}
          courseBase={courseBase}
          selected={
            picked ??
            Math.min(info.data.defaultQuestions, info.data.availableQuestions)
          }
          onSelect={setPicked}
          onStart={handleStart}
          isStarting={startQuiz.isPending}
          isError={startQuiz.isError}
        />
      )}
    </div>
  );
};

const PracticeStart = ({
  info,
  courseBase,
  selected,
  onSelect,
  onStart,
  isStarting,
  isError,
}: {
  info: PracticeInfo;
  courseBase: string;
  selected: number;
  onSelect: (n: number) => void;
  onStart: (n: number) => void;
  isStarting: boolean;
  isError: boolean;
}) => {
  const choices = sizeChoices(info);
  // The default may not be one of the buttons; snap to the closest one so a button always looks selected.
  const current = choices.includes(selected)
    ? selected
    : (choices.filter((n) => n <= selected).at(-1) ?? choices[0]);
  return (
    <>
      <p className="mb-1 mt-0 text-sm font-medium">Number of questions</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {choices.map((n) => (
          <Button
            key={n}
            type="button"
            size="sm"
            variant={n === current ? 'default' : 'outline'}
            aria-pressed={n === current}
            onClick={() => onSelect(n)}
          >
            {n}
          </Button>
        ))}
      </div>
      <Button
        className="w-full"
        disabled={isStarting}
        onClick={() => onStart(current)}
      >
        {isStarting ? 'Preparing quiz…' : 'Start practice quiz'}
      </Button>
      {isError && (
        <p className="mb-0 mt-2 text-sm text-destructive">
          Could not start the quiz. Please try again.
        </p>
      )}
      {info.recentSessions.length > 0 && (
        <>
          <p className="mb-1 mt-4 text-sm font-medium">Recent attempts</p>
          <ul className="m-0 list-none space-y-2 p-0">
            {info.recentSessions.map((s) => {
              const done = s.status === 'EVALUATED' || s.status === 'SUBMITTED';
              return (
                <li key={s.id}>
                  <Link
                    to={`${courseBase}/quizzes/${s.id}`}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-md border p-2 text-sm text-foreground no-underline hover:border-primary',
                    )}
                  >
                    <span>
                      {formatDate(s.createdAt)} · {s.numQuestions ?? '?'} questions
                      {done && s.score !== null ? ` · ${s.score}/10` : ''}
                    </span>
                    <StatusBadge status={s.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
};