import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { Button } from '@shared/components/ui/button';
import { Card } from '@shared/components/ui/card';
import { toAsyncState } from '@shared/utils/async-state';
import { BANK_PAGE_SIZE, useBankTopics, useQuestionBank, useUpdateBankQuestion } from '../hooks/useQuestionBank';
import type { DraftQuestion, UpdateQuestionRequest } from '../types/ai-generate.types';
import { QUESTION_TYPE_LABEL } from '../utils/difficulty-scale';
import { DraftQuestionCard } from './DraftQuestionCard';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

interface RowProps {
  question: DraftQuestion;
  number: number;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onSave: (changes: UpdateQuestionRequest) => Promise<boolean>;
}

/** One bank question: a one-line summary that expands into the same editor used for drafts. */
const BankQuestionRow = ({ question, number, open, busy, onToggle, onSave }: RowProps) => (
  <li className="rounded-lg border">
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex w-full items-center gap-3 p-3 text-left"
    >
      <span className="w-8 shrink-0 text-sm font-semibold text-muted-foreground">{number}</span>
      <span className="min-w-0 flex-1 truncate text-sm">{question.stem}</span>
      <span className="hidden shrink-0 rounded-full bg-primary/25 px-2 py-0.5 text-xs text-brand sm:inline">
        {QUESTION_TYPE_LABEL[question.type]}
      </span>
      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
        Level {question.difficulty}
      </span>
      {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
    </button>
    {open && (
      <div className="border-t p-3">
        <DraftQuestionCard question={question} index={number - 1} busy={busy} onSave={onSave} />
      </div>
    )}
  </li>
);

/** Every approved question, newest first, each one editable in place. */
export const QuestionBankSection = () => {
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [kcId, setKcId] = useState('');
  const topics = useBankTopics();
  const bank = useQuestionBank(page, kcId);
  const update = useUpdateBankQuestion();
  const state = toAsyncState(bank);

  const handleSave = async (id: string, changes: UpdateQuestionRequest): Promise<boolean> => {
    try {
      await update.mutateAsync({ id, changes });
      toast.success('Question updated');
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    }
  };

  return (
    <div className="mt-8">
      <Card title="Question bank">
        <p className="m-0 mb-4 text-sm text-muted-foreground">
          Approved questions that students can be given. Open a question to edit it.
        </p>
        {(topics.data?.length ?? 0) > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label htmlFor="bank-topic" className="text-sm text-muted-foreground">
              Topic
            </label>
            <select
              id="bank-topic"
              value={kcId}
              onChange={(e) => {
                setKcId(e.target.value);
                setPage(1);
                setOpenId(null);
              }}
              className="h-9 min-w-48 rounded-md border bg-background px-2 text-sm"
            >
              <option value="">All topics</option>
              {topics.data?.map((t) => (
                <option key={t.kcId} value={t.kcId}>
                  {t.name} ({t.count})
                </option>
              ))}
            </select>
          </div>
        )}
        <AsyncView
          state={state}
          isEmpty={(d) => d.total === 0}
          empty={
            <EmptyState
              title={kcId ? 'No questions for this topic' : 'The question bank is empty'}
              description="Approved questions will show up here."
            />
          }
        >
          {({ items, total }) => {
            const pages = Math.max(1, Math.ceil(total / BANK_PAGE_SIZE));
            return (
              <>
                <ul className="m-0 grid list-none gap-2 p-0">
                  {items.map((q, i) => (
                    <BankQuestionRow
                      key={q.id}
                      question={q}
                      number={(page - 1) * BANK_PAGE_SIZE + i + 1}
                      open={openId === q.id}
                      busy={update.isPending}
                      onToggle={() => setOpenId((current) => (current === q.id ? null : q.id))}
                      onSave={(changes) => handleSave(q.id, changes)}
                    />
                  ))}
                </ul>
                <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                  <span>
                    {total} question{total === 1 ? '' : 's'}
                  </span>
                  {pages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                      </Button>
                      <span>
                        Page {page} / {pages}
                      </span>
                      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                        Next
                      </Button>
                    </div>
                  )}
                </div>
              </>
            );
          }}
        </AsyncView>
      </Card>
    </div>
  );
};