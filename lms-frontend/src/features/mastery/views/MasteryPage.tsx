import { useMemo, useState } from 'react';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { StatCard } from '@shared/components/StatCard';
import { toAsyncState } from '@shared/utils/async-state';
import { cn } from '@shared/utils/cn';
import { Legend } from '../components/ClassHeatmap';
import RadarChart from '../components/RadarChart';
import { TopicCard } from '../components/TopicCard';
import { useKcMastery } from '../hooks/useMastery';
import type { KcMastery } from '../types/mastery.types';
import {
  ALL_COURSES,
  courseOptions,
  filterByCourse,
  resolveCourse,
} from '../utils/course-filter';
import {
  LEVEL_LIST,
  levelOf,
  masteryLevel,
  summarizeStudent,
  toPercent,
  type LevelKey,
} from '../utils/mastery-level';
import { radarBlocker, toRadarPoints } from '../utils/radar';

type Filter = 'all' | LevelKey;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All topics' },
  { key: 'weak', label: 'Needs review' },
  { key: 'developing', label: 'Developing' },
  { key: 'strong', label: 'Mastered' },
];

const MasteryContent = ({ allKcs }: { allKcs: KcMastery[] }) => {
  const [courseFilter, setCourseFilter] = useState<string>(ALL_COURSES);
  const [filter, setFilter] = useState<Filter>('all');
  const options = useMemo(() => courseOptions(allKcs), [allKcs]);
  const course = resolveCourse(options, courseFilter);
  // Everything below (stats, level counts, list) follows the chosen course.
  const kcs = useMemo(() => filterByCourse(allKcs, course), [allKcs, course]);
  const summary = useMemo(() => summarizeStudent(kcs), [kcs]);
  const visible = useMemo(
    () =>
      kcs
        .filter((k) => filter === 'all' || levelOf(k.pMastery) === filter)
        // Weakest first: that is where the student should look.
        .sort((a, b) => a.pMastery - b.pMastery),
    [kcs, filter],
  );
  const average = masteryLevel(summary.average);
  // With a single course there is nothing to choose between.
  const hasCourseChoice = options.length > 1;
  // Topics of different courses are not comparable on one shape.
  const radarBlockedBy = radarBlocker(kcs.length, hasCourseChoice && course === ALL_COURSES);

  return (
    <div className="space-y-6">
      {hasCourseChoice && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="mastery-course-filter" className="text-sm font-medium">
            Course
          </label>
          <select
            id="mastery-course-filter"
            value={course}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="h-9 max-w-full rounded-md border bg-background px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary sm:max-w-[360px]"
          >
            <option value={ALL_COURSES}>All courses · {allKcs.length} topics</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label} · {o.topicCount} {o.topicCount === 1 ? 'topic' : 'topics'}
              </option>
            ))}
          </select>
        </div>
      )}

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
        <h2 className="m-0 text-base font-semibold">Mastery radar</h2>
        <p className="m-0 mb-3 mt-1 text-xs text-muted-foreground">
          Only topics you have practised are shown. Points inside the dashed line are not mastered yet.
        </p>
        {radarBlockedBy === null ? (
          <RadarChart points={toRadarPoints(kcs)} />
        ) : (
          <p className="m-0 py-6 text-center text-sm text-muted-foreground">{radarBlockedBy}</p>
        )}
      </section>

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
              <TopicCard key={kc.id} kc={kc} showCourses={hasCourseChoice && course === ALL_COURSES} />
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
        {(kcs) => <MasteryContent allKcs={kcs} />}
      </AsyncView>
    </div>
  );
};

export default MasteryPage;