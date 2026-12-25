import { useState } from 'react';
import { cn } from '@shared/utils/cn';
import type {
  LecturerScoreDistribution,
  ScoreDistributionBucket,
} from '../types/lecturer-dashboard.types';

const SELECT_CLASS =
  'h-7 max-w-[160px] truncate rounded-[4px] border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const EMPTY_BUCKETS: ScoreDistributionBucket[] = [
  { bucket: '<5', count: 0 },
  { bucket: '5-6.5', count: 0 },
  { bucket: '6.5-8', count: 0 },
  { bucket: '8-9', count: 0 },
  { bucket: '9-10', count: 0 },
];

export const LecturerScoreDistributionCard = ({
  distribution,
}: {
  distribution: LecturerScoreDistribution;
}) => {
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('ALL');
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');

  const activeSemesterId =
    selectedSemesterId === 'ALL' ||
    distribution.semesters.some((s) => s.id === selectedSemesterId)
      ? selectedSemesterId
      : 'ALL';

  const visibleClasses =
    activeSemesterId === 'ALL'
      ? distribution.classes
      : distribution.classes.filter((c) => c.semesterId === activeSemesterId);

  const activeClassId =
    selectedClassId === 'ALL' ||
    visibleClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : 'ALL';

  let buckets: ScoreDistributionBucket[];
  if (activeClassId !== 'ALL') {
    buckets = distribution.byClass[activeClassId] ?? EMPTY_BUCKETS;
  } else if (activeSemesterId !== 'ALL') {
    buckets = distribution.bySemester[activeSemesterId] ?? EMPTY_BUCKETS;
  } else {
    buckets = distribution.overall;
  }

  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const belowFiveCount = buckets.find((b) => b.bucket === '<5')?.count ?? 0;
  const passRate =
    total > 0 ? Math.round(((total - belowFiveCount) / total) * 100) : 0;
  const max = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <section className="flex h-full min-w-0 flex-col rounded-[5px] border bg-card">
      <header className="flex min-h-[45px] shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
          <h2 className="m-0 text-sm font-semibold">Score distribution</h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {total} graded{total > 0 ? `, ${passRate}% pass` : ''}
          </span>
        </div>
        {(distribution.semesters.length > 0 || visibleClasses.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {distribution.semesters.length > 0 && (
              <select
                aria-label="Filter score distribution by semester"
                value={activeSemesterId}
                onChange={(e) => {
                  setSelectedSemesterId(e.target.value);
                  setSelectedClassId('ALL');
                }}
                className={SELECT_CLASS}
              >
                <option value="ALL">All semesters</option>
                {distribution.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || s.semesterCode}
                  </option>
                ))}
              </select>
            )}
            {visibleClasses.length > 0 && (
              <select
                aria-label="Filter score distribution by class"
                value={activeClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className={cn(SELECT_CLASS, 'font-mono')}
              >
                <option value="ALL">All classes</option>
                {visibleClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.classCode}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </header>
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        {total === 0 ? (
          <p className="m-auto py-8 text-center text-[13px] text-muted-foreground">
            0 graded scores recorded yet.
          </p>
        ) : (
          <>
            <div
              className="grid grid-cols-5 items-end gap-3 pt-2"
              role="img"
              aria-label="Distribution of graded scores across five bands"
            >
              {buckets.map((b) => {
                const isBelowFive = b.bucket === '<5' && b.count > 0;
                const pct =
                  total > 0 ? Math.round((b.count / total) * 100) : 0;
                return (
                  <div
                    key={b.bucket}
                    className="flex min-w-0 flex-col items-center justify-end gap-1.5"
                    title={`${b.bucket}: ${b.count} (${pct}%)`}
                  >
                    <div className="flex min-h-[32px] flex-col items-center justify-end leading-tight tabular-nums">
                      <span className="text-xs font-semibold text-foreground">
                        {b.count}
                      </span>
                      <span className="text-[11px] font-normal text-muted-foreground">
                        ({pct}%)
                      </span>
                    </div>
                    <div className="flex h-32 w-full items-end justify-center border-b border-border/80 pb-px">
                      <div
                        style={{
                          height: `${Math.max(b.count > 0 ? 8 : 2, (b.count / max) * 100)}%`,
                        }}
                        className={cn(
                          'w-full max-w-[44px] rounded-t-[4px] transition-opacity',
                          b.count === 0
                            ? 'bg-muted'
                            : isBelowFive
                              ? 'bg-destructive/80'
                              : 'bg-brand/85',
                        )}
                      />
                    </div>
                    <span className="pt-1.5 text-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                      {b.bucket}
                    </span>
                  </div>
                );
              })}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-destructive/80" />
                  Below 5.0
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-brand/85" />
                  5.0 and above
                </span>
              </div>
              <span className="tabular-nums">
                {passRate}% pass ({total - belowFiveCount}/{total})
              </span>
            </footer>
          </>
        )}
      </div>
    </section>
  );
};
