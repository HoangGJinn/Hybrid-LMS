import { useMemo } from 'react';
import { useParams } from 'react-router';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { StatCard } from '@shared/components/StatCard';
import { toAsyncState } from '@shared/utils/async-state';
import { ClassHeatmap, Legend } from '../components/ClassHeatmap';
import { useClassMastery } from '../hooks/useMastery';
import type { ClassMastery } from '../types/mastery.types';
import {
  LEVEL_LIST,
  masteryLevel,
  summarizeClass,
  toPercent,
} from '../utils/mastery-level';

const ClassMasteryContent = ({ data }: { data: ClassMastery }) => {
  const summary = useMemo(() => summarizeClass(data), [data]);
  const avg = summary.classAverage;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Students practising"
          value={`${summary.practisingCount} / ${summary.studentCount}`}
          hint={`${summary.studentCount - summary.practisingCount} have not started`}
        />
        <StatCard
          label="Class average"
          value={
            avg === null ? '—' : <span style={{ color: masteryLevel(avg).color }}>{toPercent(avg)}%</span>
          }
          hint={avg === null ? undefined : masteryLevel(avg).label}
        />
        <StatCard
          label="Weakest topic"
          value={<span className="line-clamp-1 text-lg">{summary.weakestTopic?.topic.name ?? '—'}</span>}
          hint={
            summary.weakestTopic?.average == null
              ? undefined
              : `${toPercent(summary.weakestTopic.average)}% class average`
          }
        />
        <StatCard
          label="Need attention"
          value={summary.attention.length}
          hint="No practice, low average or 2+ weak topics"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="m-0 mb-1 text-base font-semibold">Level of each topic</h2>
          <p className="m-0 mb-4 text-xs text-muted-foreground">
            How many students are mastered, developing or weak in each topic.
          </p>
          <ul className="m-0 list-none space-y-4 p-0">
            {summary.distribution.map((d) => {
              const total = summary.studentCount || 1;
              return (
                <li key={d.topic.kcId}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{d.topic.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {d.average === null ? 'Nobody practised' : `avg ${toPercent(d.average)}%`}
                    </span>
                  </div>
                  <div
                    className="flex h-3 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${d.strong} mastered, ${d.developing} developing, ${d.weak} weak, ${d.untouched} not practised`}
                  >
                    {LEVEL_LIST.map((l) => (
                      <span
                        key={l.key}
                        title={`${l.label}: ${d[l.key]}`}
                        style={{ width: `${(d[l.key] / total) * 100}%`, background: l.color }}
                      />
                    ))}
                  </div>
                  <p className="m-0 mt-1 text-xs text-muted-foreground">
                    {d.strong} mastered · {d.developing} developing · {d.weak} weak · {d.untouched} not practised
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="m-0 mb-1 text-base font-semibold">Students who need attention</h2>
          <p className="m-0 mb-4 text-xs text-muted-foreground">Lowest average first.</p>
          {summary.attention.length === 0 ? (
            <p className="m-0 py-6 text-center text-sm text-muted-foreground">
              Everyone who practised is on track.
            </p>
          ) : (
            <ul className="m-0 max-h-[360px] list-none space-y-2 overflow-y-auto p-0">
              {summary.attention.map(({ student, average, weakTopics, practised }) => (
                <li key={student.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">
                      {student.fullName}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">{student.studentCode}</span>
                    </span>
                    {average === null ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        Not started
                      </span>
                    ) : (
                      <span className="font-semibold tabular-nums" style={{ color: masteryLevel(average).color }}>
                        {toPercent(average)}%
                      </span>
                    )}
                  </div>
                  {weakTopics.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {weakTopics.map((t) => (
                        <span
                          key={t.kcId}
                          className="rounded-full px-2 py-0.5 text-xs"
                          style={{ background: LEVEL_LIST[2].soft, color: LEVEL_LIST[2].color }}
                        >
                          {t.name}
                        </span>
                      ))}
                    </div>
                  )}
                  {average !== null && weakTopics.length === 0 && (
                    <p className="m-0 mt-1 text-xs text-muted-foreground">
                      Practised {practised} of {data.topics.length} topics.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="m-0 mb-1 text-base font-semibold">Mastery by student and topic</h2>
        <p className="m-0 mb-3 text-xs text-muted-foreground">
          Weakest students first. Click a column title to re-sort.
        </p>
        <div className="mb-3">
          <Legend />
        </div>
        <ClassHeatmap data={data} summary={summary} />
      </section>
    </div>
  );
};

/** Lecturer tab "Competencies" of one class: how every student stands on every topic. */
const ClassMasteryPage = () => {
  const { courseId = '' } = useParams();
  const state = toAsyncState(useClassMastery(courseId));
  return (
    <AsyncView
      state={state}
      isEmpty={(d) => d.topics.length === 0 || d.students.length === 0}
      empty={
        <EmptyState
          title="No mastery data for this class"
          description="Link documents to topics and have students practise them to see results here."
        />
      }
    >
      {(data) => <ClassMasteryContent data={data} />}
    </AsyncView>
  );
};

export default ClassMasteryPage;