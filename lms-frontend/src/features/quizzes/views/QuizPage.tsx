import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { StatusBadge } from '@shared/components/ui/badge';
import { Button } from '@shared/components/ui/button';
import { toAsyncState } from '@shared/utils/async-state';
import { QuizNavigator } from '../components/QuizNavigator';
import { QuizPagination } from '../components/QuizPagination';
import { QuizQuestionCard } from '../components/QuizQuestionCard';
import { useFinishQuiz } from '../hooks/useFinishQuiz';
import { useQuiz } from '../hooks/useQuiz';
import type { QuizSession } from '../types/quizzes.types';

const PAGE_SIZE = 10;

const QuizPage = () => {
  const { courseId = '', quizId = '' } = useParams();
  const courseBase = `/student/courses/${courseId}`;
  const state = toAsyncState(useQuiz(quizId));
  return (
    <AsyncView
      state={state}
      empty={
        <EmptyState
          title="Quiz not found"
          action={<Link to={courseBase}>Back to course</Link>}
        />
      }
    >
      {(quiz) => (
        <QuizRunner key={quiz.id} quiz={quiz} courseBase={courseBase} />
      )}
    </AsyncView>
  );
};

const QuizRunner = ({
  quiz,
  courseBase,
}: {
  quiz: QuizSession;
  courseBase: string;
}) => {
  const finishQuiz = useFinishQuiz();
  const [page, setPage] = useState(0);
  const finished = quiz.status === 'EVALUATED' || quiz.status === 'SUBMITTED';
  const total = quiz.questions.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = page * PAGE_SIZE;
  const visible = quiz.questions.slice(first, first + PAGE_SIZE);

  const goToPage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** Opens the page holding the question, then scrolls to it once that page is rendered. */
  const goToQuestion = (index: number) => {
    setPage(Math.floor(index / PAGE_SIZE));
    window.requestAnimationFrame(() =>
      document
        .getElementById(`question-${quiz.questions[index].id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={quiz.title}
        subtitle={`${total} questions · page ${page + 1} of ${pageCount}`}
        actions={<StatusBadge status={quiz.status} />}
      />
      {finished && quiz.score !== null && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-primary/30 bg-primary/15 p-5">
          <div>
            <p className="m-0 text-sm text-muted-foreground">Your score</p>
            <p className="m-0 text-3xl font-bold text-brand">
              {quiz.score} / 10
            </p>
          </div>
          <div className="text-sm text-muted-foreground">
            {quiz.correctCount} of {total} correct
          </div>
          <Button asChild variant="outline">
            <Link to={courseBase}>Back to course</Link>
          </Button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <ol className="m-0 space-y-4 p-0">
            {visible.map((q, i) => (
              <QuizQuestionCard
                key={q.id}
                quizId={quiz.id}
                question={q}
                number={first + i + 1}
                locked={finished}
              />
            ))}
          </ol>
          <QuizPagination page={page} pageCount={pageCount} onChange={goToPage} />
        </div>
        <aside>
          <QuizNavigator
            quiz={quiz}
            currentPage={page}
            pageSize={PAGE_SIZE}
            finished={finished}
            isFinishing={finishQuiz.isPending}
            isFinishError={finishQuiz.isError}
            onSelect={goToQuestion}
            onFinish={() => finishQuiz.mutate(quiz.id)}
          />
        </aside>
      </div>
    </div>
  );
};

export default QuizPage;
