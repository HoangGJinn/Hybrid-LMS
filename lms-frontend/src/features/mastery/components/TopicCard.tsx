import { useState } from 'react';
import { Check, ChevronDown, Minus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { cn } from '@shared/utils/cn';
import { useKcHistory } from '../hooks/useMastery';
import type { KcHistoryEntry, KcMastery } from '../types/mastery.types';
import {
  MIN_CONFIDENT_ATTEMPTS,
  toPercent,
  trendOf,
} from '../utils/mastery-level';
import { LevelPill, MasteryBar } from './MasteryBar';
import { MasteryTimeline } from './MasteryTimeline';
import { Sparkline } from './Sparkline';

const Trend = ({ points }: { points: readonly number[] }) => {
  const delta = trendOf(points);
  if (delta === null || Math.abs(delta) < 0.01) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Minus className="h-3.5 w-3.5" /> Steady
      </span>
    );
  }
  const up = delta > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-medium"
      style={{ color: up ? 'hsl(var(--success))' : 'hsl(var(--destructive))' }}
    >
      <Icon className="h-3.5 w-3.5" />
      {up ? '+' : ''}
      {Math.round(delta * 100)} pts
    </span>
  );
};

const HistoryList = ({ entries }: { entries: readonly KcHistoryEntry[] }) => (
  <ol className="m-0 list-none space-y-1.5 p-0">
    {[...entries].reverse().map((e, i) => {
      const number = entries.length - i;
      const delta = Math.round((e.pAfter - e.pBefore) * 100);
      return (
        <li
          key={e.answerId}
          className="flex items-start gap-3 rounded-lg border bg-card px-3 py-2 text-sm"
        >
          <span
            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: e.isCorrect ? 'hsl(var(--success))' : 'hsl(var(--destructive))' }}
            aria-label={e.isCorrect ? 'Correct' : 'Wrong'}
          >
            {e.isCorrect ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn('m-0 line-clamp-2', e.stem === null && 'italic text-muted-foreground')}>
              {e.stem ?? 'Question no longer in the bank'}
            </p>
            <p className="m-0 mt-0.5 text-xs text-muted-foreground">
              #{number} · {new Date(e.answeredAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </div>
          <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            {toPercent(e.pBefore)}% {'->'} {toPercent(e.pAfter)}%
            <span
              className="ml-1.5 font-semibold"
              style={{ color: delta >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))' }}
            >
              {delta >= 0 ? '+' : ''}
              {delta}
            </span>
          </span>
        </li>
      );
    })}
  </ol>
);

/** One topic: level, bar with the 40/70 marks, trend; opens into the progress chart and every answer. `showCourses` names the courses it belongs to. */
export const TopicCard = ({ kc, showCourses = false }: { kc: KcMastery; showCourses?: boolean }) => {
  const [open, setOpen] = useState(false);
  const history = useKcHistory(kc.kcId, open);
  const accuracy = kc.attemptsCount > 0 ? Math.round((kc.correctCount / kc.attemptsCount) * 100) : 0;

  return (
    <article className="rounded-xl border bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-6 gap-y-3 rounded-xl p-4 text-left"
      >
        <div className="min-w-[180px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-sm font-semibold">{kc.kcName}</h3>
            <LevelPill value={kc.pMastery} />
            {kc.attemptsCount < MIN_CONFIDENT_ATTEMPTS && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                Low confidence
              </span>
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <MasteryBar value={kc.pMastery} label={`${kc.kcName} mastery`} />
            <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums">
              {toPercent(kc.pMastery)}%
            </span>
          </div>
          <p className="m-0 mt-1.5 text-xs text-muted-foreground">
            {kc.attemptsCount} answers · {kc.correctCount} correct ({accuracy}%)
            {showCourses && kc.courses.length > 0 && (
              <> · {kc.courses.map((c) => c.code || c.name).join(', ')}</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end gap-1">
            <Sparkline points={kc.recentPoints} />
            <Trend points={kc.recentPoints} />
          </div>
          <ChevronDown
            className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
          />
        </div>
      </button>

      {open && (
        <div className="space-y-4 border-t p-4">
          {history.isPending && <p className="m-0 text-sm text-muted-foreground">Loading answers…</p>}
          {history.isError && <p className="m-0 text-sm text-destructive">Could not load the answer history.</p>}
          {history.data && history.data.length === 0 && (
            <p className="m-0 text-sm text-muted-foreground">No answers recorded yet.</p>
          )}
          {history.data && history.data.length > 0 && (
            <>
              <div>
                <h4 className="m-0 mb-2 text-sm font-semibold">Progress over your last {history.data.length} answers</h4>
                <MasteryTimeline entries={history.data} />
              </div>
              <div>
                <h4 className="m-0 mb-2 text-sm font-semibold">Answer by answer</h4>
                <HistoryList entries={history.data} />
              </div>
            </>
          )}
        </div>
      )}
    </article>
  );
};