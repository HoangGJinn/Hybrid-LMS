import { Fragment, useState } from 'react';
import { toast } from 'sonner';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { Button } from '@shared/components/ui/button';
import { toAsyncState } from '@shared/utils/async-state';
import {
  BANK_PAGE_SIZE,
  useBankDocuments,
  useBankTopics,
  useQuestionBank,
  useUpdateBankQuestion,
} from '../hooks/useQuestionBank';
import type { UpdateQuestionRequest } from '../types/ai-generate.types';
import { BankQuestionRow } from './BankQuestionRow';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');
const selectClass = 'h-9 min-w-48 rounded-md border bg-background px-2 text-sm';

interface Props {
  /** The class (course) whose questions are shown. Mount with `key={classId}` so filters reset when it changes. */
  classId: string;
  /** Lock the panel to one document: no filters, and nothing at all is drawn when it has no questions. */
  documentId?: string;
  /** Heading drawn above the list (with the question count). */
  title?: string;
}

/** Approved questions of one class, filterable by topic and document, grouped by topic, each editable in place. */
export const QuestionBankPanel = ({ classId, documentId, title }: Props) => {
  const lockedToDocument = documentId !== undefined;
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [kcId, setKcId] = useState('');
  const [docId, setDocId] = useState('');
  const topics = useBankTopics(lockedToDocument ? '' : classId);
  const documents = useBankDocuments(lockedToDocument ? '' : classId);
  const bank = useQuestionBank(page, { classId, kcId, documentId: documentId ?? docId }, classId !== '');
  const update = useUpdateBankQuestion();
  const state = toAsyncState(bank);
  const titleOf = new Map((documents.data ?? []).map((d) => [d.documentId, d.title]));

  const resetPage = () => {
    setPage(1);
    setOpenId(null);
  };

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

  const filtered = kcId !== '' || docId !== '';

  return (
    <div className="min-w-0">
      {!lockedToDocument && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {(topics.data?.length ?? 0) > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Topic
              <select
                value={kcId}
                onChange={(e) => {
                  setKcId(e.target.value);
                  resetPage();
                }}
                className={selectClass}
              >
                <option value="">All topics</option>
                {topics.data?.map((t) => (
                  <option key={t.kcId} value={t.kcId}>
                    {t.name} ({t.count})
                  </option>
                ))}
              </select>
            </label>
          )}
          {(documents.data?.length ?? 0) > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Document
              <select
                value={docId}
                onChange={(e) => {
                  setDocId(e.target.value);
                  resetPage();
                }}
                className={selectClass}
              >
                <option value="">All documents</option>
                {documents.data?.map((d) => (
                  <option key={d.documentId} value={d.documentId}>
                    {d.title} ({d.count})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <AsyncView
        state={state}
        isEmpty={(d) => d.total === 0}
        empty={
          lockedToDocument ? <></> : (
            <EmptyState
              title={filtered ? 'No questions match these filters' : 'The question bank is empty'}
              description="Approved questions will show up here."
            />
          )
        }
      >
        {({ items, total }) => {
          const pages = Math.max(1, Math.ceil(total / BANK_PAGE_SIZE));
          return (
            <>
              {title && (
                <h3 className="m-0 mb-3 text-base font-semibold">
                  {title} <span className="font-normal text-muted-foreground">({total})</span>
                </h3>
              )}
              <ul className="m-0 grid min-w-0 list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">
                {items.map((q, i) => {
                  const showTopic = !kcId && q.kcName && q.kcName !== items[i - 1]?.kcName;
                  return (
                    <Fragment key={q.id}>
                      {showTopic && (
                        <li className="mt-2 list-none text-xs font-semibold uppercase tracking-wide text-muted-foreground first:mt-0">
                          {q.kcName}
                        </li>
                      )}
                      <BankQuestionRow
                        question={q}
                        number={(page - 1) * BANK_PAGE_SIZE + i + 1}
                        open={openId === q.id}
                        busy={update.isPending}
                        documentTitle={q.documentId ? titleOf.get(q.documentId) : undefined}
                        onToggle={() => setOpenId((current) => (current === q.id ? null : q.id))}
                        onSave={(changes) => handleSave(q.id, changes)}
                      />
                    </Fragment>
                  );
                })}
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
    </div>
  );
};