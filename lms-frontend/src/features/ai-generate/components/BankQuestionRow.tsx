import { ChevronDown, ChevronUp } from 'lucide-react';
import type { DraftQuestion, UpdateQuestionRequest } from '../types/ai-generate.types';
import { QUESTION_TYPE_LABEL } from '../utils/difficulty-scale';
import { DraftQuestionCard } from './DraftQuestionCard';

interface Props {
  question: DraftQuestion;
  number: number;
  open: boolean;
  busy: boolean;
  /** Title of the source document, shown as a chip when known. */
  documentTitle?: string;
  onToggle: () => void;
  onSave: (changes: UpdateQuestionRequest) => Promise<boolean>;
}

/** One bank question: a one-line summary that expands into the same editor used for drafts. */
export const BankQuestionRow = ({ question, number, open, busy, documentTitle, onToggle, onSave }: Props) => (
  <li className="min-w-0 rounded-lg border">
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex w-full min-w-0 items-center gap-3 p-3 text-left"
    >
      <span className="w-8 shrink-0 text-sm font-semibold text-muted-foreground">{number}</span>
      <span className="min-w-0 flex-1 truncate text-sm">{question.stem}</span>
      {documentTitle && (
        <span className="hidden max-w-40 shrink-0 truncate rounded-full border px-2 py-0.5 text-xs text-muted-foreground md:inline">
          {documentTitle}
        </span>
      )}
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