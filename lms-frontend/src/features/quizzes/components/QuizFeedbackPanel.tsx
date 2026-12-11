import { Lightbulb, Loader2, Sparkles } from 'lucide-react';
import type { KcFeedback, QuizFeedback } from '../types/quizzes.types';
import { useQuizFeedback } from '../hooks/useQuizFeedback';

const shell = 'rounded-xl border border-primary/30 bg-primary/10 p-5';

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length === 0 ? null : (
    <div className="mt-3">
      <h4 className="m-0 text-sm font-semibold">{title}</h4>
      <ul className="m-0 mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );

const FeedbackItem = ({ feedback }: { feedback: KcFeedback }) => (
  <article className="mt-3 border-t border-primary/20 pt-3 first:mt-0 first:border-t-0 first:pt-0">
    {feedback.summary && <p className="m-0 text-sm">{feedback.summary}</p>}
    <List title="Điểm tốt" items={feedback.strengths} />
    {feedback.weakPoints.length > 0 && (
      <div className="mt-3">
        <h4 className="m-0 text-sm font-semibold">Cần củng cố</h4>
        <ul className="m-0 mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {feedback.weakPoints.map((point) => (
            <li key={point.label}>
              <span className="font-medium text-foreground">{point.label}</span>
              {point.detail && ` — ${point.detail}`}
              {point.pages.length > 0 && ` (trang ${point.pages.join(', ')})`}
            </li>
          ))}
        </ul>
      </div>
    )}
    <List title="Gợi ý" items={feedback.suggestions} />
  </article>
);

const Heading = ({ children }: { children: string }) => (
  <h2 className="m-0 flex items-center gap-2 text-base font-semibold">
    <Sparkles className="h-4 w-4 text-brand" />
    {children}
  </h2>
);

const Body = ({ feedback, stalled }: { feedback: QuizFeedback; stalled: boolean }) => {
  if (feedback.status === 'READY') {
    return (
      <>
        <Heading>Nhận xét dành cho bạn</Heading>
        <div className="mt-3">
          {feedback.feedbacks.map((item) => (
            <FeedbackItem key={item.id} feedback={item} />
          ))}
        </div>
      </>
    );
  }
  if (feedback.status === 'GENERATING') {
    return (
      <>
        <Heading>Nhận xét dành cho bạn</Heading>
        {stalled ? (
          <p className="m-0 mt-2 text-sm text-muted-foreground">
            Chưa tạo được nhận xét lúc này. Nhận xét sẽ được tính vào lần nộp bài tiếp theo.
          </p>
        ) : (
          <p className="m-0 mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang viết nhận xét cho bạn...
          </p>
        )}
      </>
    );
  }
  return (
    <div className="flex items-start gap-3">
      <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
      <div>
        <p className="m-0 text-sm font-semibold">Hãy làm thêm để chúng tôi có nhận xét tốt hơn</p>
        <p className="m-0 mt-1 text-sm text-muted-foreground">
          Bạn đã trả lời {feedback.answeredCount}/{feedback.minAnswers} câu cần thiết để nhận được nhận xét.
        </p>
      </div>
    </div>
  );
};

/** Shown after the quiz is finished: Gemini's feedback, or the "practise more" message when there are too few answers. */
export const QuizFeedbackPanel = ({ quizId }: { quizId: string }) => {
  const { data, isPending, isError, stalled } = useQuizFeedback(quizId, true);
  if (isError) return null;
  return (
    <section className={shell} aria-live="polite">
      {isPending || !data ? (
        <p className="m-0 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải nhận xét...
        </p>
      ) : (
        <Body feedback={data} stalled={stalled} />
      )}
    </section>
  );
};
