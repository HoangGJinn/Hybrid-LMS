import { toast } from 'sonner';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, FileText, Loader2, Sparkles, Upload } from 'lucide-react';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { ErrorState } from '@shared/components/ErrorState';
import { PageHeader } from '@shared/components/PageHeader';
import { Button } from '@shared/components/ui/button';
import { Card } from '@shared/components/ui/card';
import { Input } from '@shared/components/ui/input';
import { Label } from '@shared/components/ui/label';
import { toAsyncState } from '@shared/utils/async-state';
import { cn } from '@shared/utils/cn';
import { ClassSelect, useClassSelection } from '@features/courses';
import {
  resolveContentType,
  useDocuments,
  useUploadDocument,
  validateDocumentFile,
  type LmsDocumentSummary,
} from '@features/documents';
import { DraftQuestionCard, type PendingEdit } from '../components/DraftQuestionCard';
import { QuestionBankSection } from '../components/QuestionBankSection';
import {
  DIFFICULTY_SCALE,
  MAX_QUESTIONS_PER_JOB,
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
} from '../utils/difficulty-scale';
import { useDraftQuestions } from '../hooks/useDraftQuestions';
import { useGenerationJob } from '../hooks/useGenerationJob';
import { useReviewDrafts } from '../hooks/useReviewDrafts';
import { useStartGeneration } from '../hooks/useStartGeneration';
import type { QuestionType, ReviewDecision, UpdateQuestionRequest } from '../types/ai-generate.types';

const steps = ['Source PDF', 'Configure', 'Review & approve'];
const PDF_TYPE = 'application/pdf';

const toggle = <T,>(items: T[], item: T): T[] =>
  items.includes(item) ? items.filter((x) => x !== item) : [...items, item];

/** The review endpoint accepts at most this many ids per call. */
const REVIEW_BATCH_SIZE = 100;

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

const isPdfName = (fileName: string) => fileName.toLowerCase().endsWith('.pdf');
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

const AiGeneratorPage = () => {
  const { classes: classesQuery, classId, setClassId } = useClassSelection();
  const classes = toAsyncState(classesQuery);
  const [step, setStep] = useState(0);
  // Links from a document page arrive with ?classId=…&documentId=… so the class and PDF are already chosen.
  const [searchParams] = useSearchParams();
  const [documentId, setDocumentId] = useState(searchParams.get('documentId') ?? '');
  const linkedClassId = searchParams.get('classId');
  useEffect(() => {
    if (linkedClassId) setClassId(linkedClassId);
  }, [linkedClassId, setClassId]);
  const [uploaded, setUploaded] = useState<LmsDocumentSummary[]>([]);
  const [numQuestions, setNumQuestions] = useState(5);
  const [types, setTypes] = useState<QuestionType[]>(['multiple_choice']);
  const [difficulties, setDifficulties] = useState<number[]>([1, 2, 3]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState({ approve: 0, reject: 0 });
  const fileInput = useRef<HTMLInputElement>(null);
  /** Unsaved edits of the draft cards, by question id; read when approving everything at once. */
  const edits = useRef(new Map<string, PendingEdit>());
  const trackEdit = useCallback((id: string, edit: PendingEdit | null) => {
    if (edit) edits.current.set(id, edit);
    else edits.current.delete(id);
  }, []);

  const docs = toAsyncState(useDocuments(classId));
  const upload = useUploadDocument();
  const startGeneration = useStartGeneration();
  const job = useGenerationJob(jobId);
  const jobStatus = job.data?.status;
  const drafts = useDraftQuestions(jobId, jobStatus === 'COMPLETED');
  const { update, review } = useReviewDrafts(jobId ?? '');
  const busy = update.isPending || review.isPending;

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const invalid = validateDocumentFile(file);
    if (invalid) return void toast.error(invalid);
    if (resolveContentType(file) !== PDF_TYPE) {
      return void toast.error('Only PDF files can be used to generate questions');
    }
    upload.mutate(
      { classId, file },
      {
        onSuccess: (document) => {
          setUploaded((all) => [document, ...all.filter((d) => d.id !== document.id)]);
          setDocumentId(document.id);
          toast.success('PDF uploaded');
        },
        onError: (error) => toast.error(errorText(error)),
      },
    );
  };

  const handleGenerate = () =>
    startGeneration.mutate(
      { classId, documentId, numQuestions, types, difficulties: [...difficulties].sort((a, b) => a - b) },
      {
        onSuccess: (started) => {
          setJobId(started.id);
          setReviewed({ approve: 0, reject: 0 });
          setStep(2);
        },
      },
    );

  const handleSave = async (id: string, changes: UpdateQuestionRequest): Promise<boolean> => {
    try {
      await update.mutateAsync({ id, changes });
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    }
  };

  const handleReview = async (id: string, decision: ReviewDecision): Promise<void> => {
    try {
      const { updated } = await review.mutateAsync({ ids: [id], decision });
      setReviewed((count) => ({ ...count, [decision]: count[decision] + updated }));
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  /** Saves any unsaved edits, then approves every draft still waiting; nothing is sent if one edit is invalid. */
  const handleApproveAll = async (): Promise<void> => {
    const ids = (drafts.data?.items ?? []).map((q) => q.id);
    const unsaved = ids.flatMap((id) => {
      const edit = edits.current.get(id);
      return edit ? [{ id, edit }] : [];
    });
    if (unsaved.some(({ edit }) => edit.problem !== null)) {
      return void toast.error('Fix the questions marked in red before approving everything');
    }
    try {
      for (const { id, edit } of unsaved) await update.mutateAsync({ id, changes: edit.changes });
      let approved = 0;
      for (const batch of chunk(ids, REVIEW_BATCH_SIZE)) {
        const { updated } = await review.mutateAsync({ ids: batch, decision: 'approve' });
        approved += updated;
      }
      setReviewed((count) => ({ ...count, approve: count.approve + approved }));
      toast.success(`${approved} question${approved === 1 ? '' : 's'} added to the question bank`);
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const reset = () => {
    setStep(0);
    setDocumentId('');
    setJobId(null);
    startGeneration.reset();
  };

  const pending = drafts.data?.items ?? [];
  const finished = jobStatus === 'COMPLETED' && drafts.isSuccess && pending.length === 0;

  return (
    <div>
      <PageHeader title="AI Assessment Generator" />
      <ol className="m-0 mb-6 flex list-none flex-wrap gap-2 p-0">
        {steps.map((s, i) => (
          <li
            key={s}
            className={cn(
              'flex items-center gap-2 rounded-full border px-3 py-1 text-sm',
              i === step
                ? 'border-primary bg-primary text-primary-foreground'
                : i < step
                  ? 'bg-primary/25 text-brand'
                  : 'bg-card text-muted-foreground',
            )}
          >
            <span className="font-semibold">{i < step ? <Check className="h-3 w-3" /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <AsyncView
          state={classes}
          isEmpty={(d) => d.length === 0}
          empty={<EmptyState title="No classes" />}
        >
          {(cls) => (
            <Card title="1. Choose a class and a PDF">
              <div className="mb-4">
                <ClassSelect
                  classes={cls}
                  value={classId}
                  onChange={(id) => {
                    setClassId(id);
                    setDocumentId('');
                    setUploaded([]);
                  }}
                />
              </div>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <Button variant="outline" disabled={upload.isPending || !classId} onClick={() => fileInput.current?.click()}>
                  {upload.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  Upload a PDF
                </Button>
                <span className="text-xs text-muted-foreground">
                  The PDF is sent to Gemini as a whole, so tables, formulas and figures are read too.
                </span>
              </div>
              <AsyncView state={docs}>
                {(list) => {
                  const pdfs = [...uploaded, ...list.filter((d) => !uploaded.some((u) => u.id === d.id))].filter((d) =>
                    isPdfName(d.fileName),
                  );
                  if (pdfs.length === 0) {
                    return <EmptyState title="No PDF documents" description="Upload a PDF to start." />;
                  }
                  return (
                    <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
                      {pdfs.map((d) => (
                        <li key={d.id}>
                          <label
                            className={cn(
                              'flex cursor-pointer items-center gap-3 rounded-lg border p-3',
                              documentId === d.id && 'border-primary bg-primary/15',
                            )}
                          >
                            <input
                              type="radio"
                              name="source-document"
                              checked={documentId === d.id}
                              onChange={() => setDocumentId(d.id)}
                            />
                            <FileText className="h-4 w-4 text-brand" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{d.title}</span>
                              <span className="block text-xs text-muted-foreground">{d.fileName}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  );
                }}
              </AsyncView>
              <div className="mt-4 flex justify-end">
                <Button disabled={documentId === ''} onClick={() => setStep(1)}>
                  Next
                </Button>
              </div>
            </Card>
          )}
        </AsyncView>
      ) : step === 1 ? (
        <Card title="2. Configure generation">
          <div className="space-y-5">
            <div>
              <Label htmlFor="num">Number of questions (max {MAX_QUESTIONS_PER_JOB})</Label>
              <Input
                id="num"
                type="number"
                min={1}
                max={MAX_QUESTIONS_PER_JOB}
                value={numQuestions}
                onChange={(e) =>
                  setNumQuestions(Math.max(1, Math.min(MAX_QUESTIONS_PER_JOB, Number(e.target.value) || 1)))
                }
                className="max-w-32"
              />
            </div>
            <div>
              <Label>Question types</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUESTION_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={types.includes(t)}
                    onClick={() => setTypes((all) => toggle(all, t))}
                    className={cn(
                      'rounded-md border px-3 py-2 text-sm',
                      types.includes(t) ? 'border-primary bg-primary/25 font-medium text-brand' : 'bg-card',
                    )}
                  >
                    {QUESTION_TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>Difficulty levels (questions are spread evenly across the ones you pick)</Label>
              <ul className="m-0 mt-2 grid list-none gap-2 p-0">
                {DIFFICULTY_SCALE.map((d) => (
                  <li key={d.level}>
                    <button
                      type="button"
                      aria-pressed={difficulties.includes(d.level)}
                      onClick={() => setDifficulties((all) => toggle(all, d.level))}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-sm',
                        difficulties.includes(d.level) ? 'border-primary bg-primary/15' : 'bg-card',
                      )}
                    >
                      <span className="font-semibold">{d.level}</span>
                      <span className="font-medium">{d.bloom}</span>
                      <span className="text-xs text-muted-foreground">{d.form}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {startGeneration.error && <ErrorState message={startGeneration.error.message} onRetry={handleGenerate} />}
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(0)} disabled={startGeneration.isPending}>
                Back
              </Button>
              <Button
                onClick={handleGenerate}
                disabled={startGeneration.isPending || types.length === 0 || difficulties.length === 0}
              >
                {startGeneration.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Starting…
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Generate questions
                  </>
                )}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {job.isError ? (
            <ErrorState message={errorText(job.error)} onRetry={() => void job.refetch()} />
          ) : jobStatus === 'FAILED' ? (
            <Card title="Generation failed">
              <p className="m-0 mb-4 text-sm text-destructive">{job.data?.error ?? 'Gemini could not generate questions.'}</p>
              <Button variant="outline" onClick={() => setStep(1)}>
                Back to settings
              </Button>
            </Card>
          ) : jobStatus !== 'COMPLETED' ? (
            <Card>
              <div className="flex items-center justify-center gap-3 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                Gemini is reading the PDF and drafting questions. This can take a minute.
              </div>
            </Card>
          ) : drafts.isError ? (
            <ErrorState message={errorText(drafts.error)} onRetry={() => void drafts.refetch()} />
          ) : finished ? (
            <Card>
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
                  <Check className="h-6 w-6" />
                </div>
                <p className="m-0 text-lg font-semibold">Review finished</p>
                <p className="m-0 text-sm text-muted-foreground">
                  {reviewed.approve} approved into the question bank, {reviewed.reject} rejected.
                </p>
                <Button onClick={reset}>Generate more</Button>
              </div>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="m-0 text-sm text-muted-foreground">
                  {pending.length} draft question{pending.length === 1 ? '' : 's'} waiting. Nothing enters the question
                  bank until you approve it.
                  {(job.data?.skippedCount ?? 0) > 0 &&
                    ` ${job.data?.skippedCount} generated question(s) were dropped because they failed validation.`}
                </p>
                <Button disabled={busy || pending.length === 0} onClick={() => void handleApproveAll()}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                  Approve all ({pending.length})
                </Button>
              </div>
              {pending.map((q, i) => (
                <DraftQuestionCard
                  key={q.id}
                  question={q}
                  index={i}
                  busy={busy}
                  onSave={(changes) => handleSave(q.id, changes)}
                  onReview={(decision) => handleReview(q.id, decision)}
                  onEditsChange={trackEdit}
                />
              ))}
            </>
          )}
        </div>
      )}
      {step === 0 && classId && <QuestionBankSection classId={classId} />}
    </div>
  );
};

export default AiGeneratorPage;