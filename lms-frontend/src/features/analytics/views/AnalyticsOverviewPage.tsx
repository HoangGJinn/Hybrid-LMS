import { useState } from 'react';
import { toast } from 'sonner';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { StatCard } from '@shared/components/StatCard';
import { Button } from '@shared/components/ui/button';
import { Card } from '@shared/components/ui/card';
import { toAsyncState } from '@shared/utils/async-state';
import { cn } from '@shared/utils/cn';
import { AnalyticsClassRow } from '../components/AnalyticsClassRow';
import { AtRiskStudentRow } from '../components/AtRiskStudentRow';
import { useLecturerAnalytics } from '../hooks/useLecturerAnalytics';
import type { AtRiskStudent, LecturerAnalytics } from '../types/analytics.types';
import {
  atRiskHint,
  formatPercent,
  masteryLabel,
  masteryTextTone,
  needsAttentionHint,
} from '../utils/analytics-format';

type ClassFilter = 'all' | 'attention' | 'onTrack';

/** Students shown before "View all". */
const VISIBLE_STUDENTS = 4;

const FilterChip = ({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={cn(
      'rounded-full border px-4 py-1.5 text-sm transition-colors',
      active
        ? 'border-primary bg-primary/15 text-brand'
        : 'bg-card text-muted-foreground hover:bg-muted',
    )}
  >
    {children}
  </button>
);

const OverviewContent = ({ data }: { data: LecturerAnalytics }) => {
  const [filter, setFilter] = useState<ClassFilter>('all');
  const [showAllStudents, setShowAllStudents] = useState(false);
  const { summary, thresholds, classes, atRiskStudents } = data;

  const attentionCount = classes.filter((c) => c.needsAttention).length;
  const shownClasses = classes.filter((c) =>
    filter === 'all' ? true : filter === 'attention' ? c.needsAttention : !c.needsAttention,
  );
  const shownStudents = showAllStudents
    ? atRiskStudents
    : atRiskStudents.slice(0, VISIBLE_STUDENTS);

  // TODO: connect to a notification endpoint (e.g. POST /api/lecturer/analytics/students/:id/remind).
  const remind = (student: AtRiskStudent) =>
    toast.info(`Reminders are not available yet (${student.fullName}).`);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Classes"
          value={summary.classCount}
          hint={`${summary.studentCount} students in total`}
        />
        <StatCard
          label="Average mastery"
          value={
            <span className={masteryTextTone(summary.avgMastery)}>
              {formatPercent(summary.avgMastery)}
            </span>
          }
          hint={masteryLabel(summary.avgMastery)}
        />
        <StatCard
          label="Students at risk"
          value={
            <span
              className={summary.studentsAtRisk > 0 ? 'text-destructive' : undefined}
            >
              {summary.studentsAtRisk}
            </span>
          }
          hint={atRiskHint(thresholds)}
        />
        <StatCard
          label="Classes needing attention"
          value={
            <>
              {summary.classesNeedingAttention}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                of {summary.classCount}
              </span>
            </>
          }
          hint={needsAttentionHint(thresholds)}
        />
      </div>

      <Card title="Your classes">
        <p className="m-0 -mt-2 mb-4 text-sm text-muted-foreground">
          Lowest mastery first. Open a class to see which topics are weak.
        </p>
        <div className="mb-2 flex flex-wrap gap-2">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>
            {`All · ${classes.length}`}
          </FilterChip>
          <FilterChip
            active={filter === 'attention'}
            onClick={() => setFilter('attention')}
          >
            {`Needs attention · ${attentionCount}`}
          </FilterChip>
          <FilterChip
            active={filter === 'onTrack'}
            onClick={() => setFilter('onTrack')}
          >
            {`On track · ${classes.length - attentionCount}`}
          </FilterChip>
        </div>
        {shownClasses.length === 0 ? (
          <p className="m-0 py-6 text-center text-sm text-muted-foreground">
            No classes in this group.
          </p>
        ) : (
          <ul className="m-0 list-none border-t p-0">
            {shownClasses.map((c) => (
              <AnalyticsClassRow key={c.classId} item={c} />
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Students who need attention"
        actions={
          atRiskStudents.length > VISIBLE_STUDENTS && (
            <Button
              variant="link"
              size="sm"
              onClick={() => setShowAllStudents((v) => !v)}
            >
              {showAllStudents ? 'Show less' : `View all ${atRiskStudents.length}`}
            </Button>
          )
        }
      >
        <p className="m-0 -mt-2 mb-4 text-sm text-muted-foreground">
          Across all classes. Students at risk in more than one class come first.
        </p>
        {atRiskStudents.length === 0 ? (
          <p className="m-0 py-6 text-center text-sm text-muted-foreground">
            {`No student is ${atRiskHint(thresholds).toLowerCase()}.`}
          </p>
        ) : (
          <ul className="m-0 list-none border-t p-0">
            {shownStudents.map((s) => (
              <AtRiskStudentRow key={s.studentId} student={s} onRemind={remind} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

const AnalyticsOverviewPage = () => {
  // `undefined` = newest semester; the server tells us which one that is.
  const [semesterId, setSemesterId] = useState<string | undefined>();
  const query = useLecturerAnalytics(semesterId);
  const state = toAsyncState(query);
  const semesters = query.data?.semesters ?? [];

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Across all your classes this semester."
        actions={
          semesters.length > 1 && (
            <select
              aria-label="Select semester"
              value={semesterId ?? query.data?.semester?.id ?? ''}
              onChange={(e) => setSemesterId(e.target.value)}
              className="h-9 rounded-md border bg-card px-3 text-sm"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )
        }
      />
      <AsyncView
        state={state}
        isEmpty={(d) => d.classes.length === 0}
        empty={
          <EmptyState
            title="No classes in this semester"
            description="Analytics appear once you teach a class and students start practising."
          />
        }
      >
        {(data) => <OverviewContent key={data.semester?.id} data={data} />}
      </AsyncView>
    </div>
  );
};

export default AnalyticsOverviewPage;