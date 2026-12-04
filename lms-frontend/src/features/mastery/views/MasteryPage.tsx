import { useMemo, useState } from 'react';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { StatCard } from '@shared/components/StatCard';
import { toAsyncState } from '@shared/utils/async-state';
import { cn } from '@shared/utils/cn';
import { Legend } from '../components/ClassHeatmap';
import { TopicCard } from '../components/TopicCard';
import { useKcMastery } from '../hooks/useMastery';
import type { KcMastery } from '../types/mastery.types';
import {
  LEVEL_LIST,
  levelOf,
  masteryLevel,
  summarizeStudent,
  toPercent,
  type LevelKey,
} from '../utils/mastery-level';

type Filter = 'all' | LevelKey;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All topics' },
  { key: 'weak', label: 'Needs review' },
  { key: 'developing', label: 'Developing' },
  { key: 'strong', label: 'Mastered' },
];

const MasteryContent = ({ kcs }: { kcs: KcMastery[] }) => {
  const summary = useMemo(() => summarizeStudent(kcs), [kcs]);
  const [filter, setFilter] = useState<Filter>('all');
  const visible = useMemo(
    () =>
      kcs
        .filter((k) => filter === 'all' || levelOf(k.pMastery) === filter)
        // Weakest first: that is where the student should look.
        .sort((a, b) => a.pMastery - b.pMastery),
    [kcs, filter],
  );
  const average = masteryLevel(summary.average);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Average mastery"
          value={<span style={{ color: average.color }}>{toPercent(summary.average)}%</span>}
          hint={`${average.label} · across ${summary.topicCount} topics`}
        />
        <StatCard
          label="Topics by level"
          value={
            <span className="flex items-baseline gap-3 text-xl">
              {[...LEVEL_LIST].map((l) => (
                <span key={l.key} style={{ color: l.color }}>
                  {summary[l.key]}
                  <span className="ml-1 text-xs font-medium text-muted-foreground">
                    {l.key === 'strong' ? 'mastered' : l.key === 'developing' ? 'developing' : 'weak'}
                  </span>
                </span>
              ))}
            </span>
          }
          hint="Mastered 70%+ · weak below 40%"
        />
        <StatCard
          label="Questions answered"
          value={summary.totalAttempts}
          hint={summary.accuracy === null ? undefined : `${toPercent(summary.accuracy)}% answered correctly`}
        />
        <StatCard
          label="Focus next on"
          value={<span className="line-clamp-1 text-lg">{summary.weakest?.kcName ?? '—'}</span>}
          hint={summary.weakest ? `${toPercent(summary.weakest.pMastery)}% mastery, your lowest topic` : undefined}
        />
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-base font-semibold">Your topics</h2>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter topics by level">
            {FILTERS.map((f) => {
              const count = f.key === 'all' ? kcs.length : summary[f.key];
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    active ? 'border-primary bg-primary/15 text-brand' : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  {f.label} · {count}
                </button>
              );
            })}
          </div>
        </div>
        <p className="m-0 mb-3 text-xs text-muted-foreground">
          Select a topic to see how your mastery moved and every question you answered.
        </p>
        <div className="mb-4">
          <Legend />
        </div>
        {visible.length === 0 ? (
          <p className="m-0 py-6 text-center text-sm text-muted-foreground">No topics at this level.</p>
        ) : (
          <div className="space-y-3">
            {visible.map((kc) => (
              <TopicCard key={kc.id} kc={kc} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const MasteryPage = () => {
  const state = toAsyncState(useKcMastery());
  return (
    <div>
      <PageHeader
        title="Knowledge Mastery"
        subtitle="How well you know each topic, based on the practice questions you answered."
      />
      <AsyncView
        state={state}
        isEmpty={(kcs) => kcs.length === 0}
        empty={
          <EmptyState
            title="No mastery data yet"
            description="Practise a document's questions to start tracking your mastery."
          />
        }
      >
        {(kcs) => <MasteryContent kcs={kcs} />}
      </AsyncView>
    </div>
  );
};

export default MasteryPage;