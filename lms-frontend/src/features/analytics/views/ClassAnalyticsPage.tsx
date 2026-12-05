import { useNavigate, useParams } from 'react-router';
import { AsyncView } from '@shared/components/AsyncView';
import { Bar } from '@shared/components/Bar';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { StatCard } from '@shared/components/StatCard';
import { Card } from '@shared/components/ui/card';
import { toAsyncState } from '@shared/utils/async-state';
import { cn } from '@shared/utils/cn';
import { masteryTone } from '@shared/utils/mastery-tone';
import { AnalyticsClassSelect } from '../components/AnalyticsClassSelect';
import { DeltaBadge } from '../components/DeltaBadge';
import { useClassAnalytics } from '../hooks/useClassAnalytics';
import { useLecturerAnalytics } from '../hooks/useLecturerAnalytics';
import type { ClassAnalytics, ClassStudentStat } from '../types/analytics.types';
import {
  analyticsPath,
  formatLastActive,
  formatPercent,
  initials,
  masteryLabel,
  masteryTextTone,
} from '../utils/analytics-format';

const StudentRow = ({ student }: { student: ClassStudentStat }) => (
  <li className="flex items-center gap-3 border-b py-3 last:border-b-0">
    <span
      aria-hidden="true"
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
        student.atRisk
          ? 'bg-destructive/10 text-destructive'
          : 'bg-muted text-muted-foreground',
      )}
    >
      {initials(student.fullName)}
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{student.fullName}</span>
        <span className="text-xs text-muted-foreground">
          {student.studentCode}
        </span>
        {student.atRisk && (
          <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
            At risk
          </span>
        )}
      </div>
      <p className="m-0 truncate text-sm text-muted-foreground">
        {student.mastery === null
          ? 'No practice data yet'
          : `Weakest: ${student.weakestTopic ?? '—'}`}
        {' · '}
        {formatLastActive(student.daysInactive)}
      </p>
    </div>
    <div className="w-28 shrink-0 text-right">
      <span
        className={cn('text-lg font-bold', student.atRisk && 'text-destructive')}
      >
        {formatPercent(student.mastery)}
      </span>
      <Bar
        value={(student.mastery ?? 0) * 100}
        className={
          student.mastery === null
            ? 'bg-muted-foreground/30'
            : masteryTone(student.mastery)
        }
      />
    </div>
  </li>
);

const ClassContent = ({ data }: { data: ClassAnalytics }) => (
  <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        label="Average mastery"
        value={
          <span className={masteryTextTone(data.avgMastery)}>
            {formatPercent(data.avgMastery)}
          </span>
        }
        hint={masteryLabel(data.avgMastery)}
      />
      <StatCard label="Students" value={data.studentCount} />
      <StatCard
        label="At risk"
        value={
          <span className={data.atRiskCount > 0 ? 'text-destructive' : undefined}>
            {data.atRiskCount}
          </span>
        }
        hint="Below 40% mastery"
      />
      <StatCard
        label="Last 7 days"
        value={data.delta === null ? '—' : <DeltaBadge delta={data.delta} />}
        hint="Change in average mastery"
      />
    </div>

    <Card title="Knowledge to focus on">
      <p className="m-0 -mt-2 mb-4 text-sm text-muted-foreground">
        Weakest topics first.
      </p>
      {data.kcStats.length === 0 ? (
        <p className="m-0 py-4 text-center text-sm text-muted-foreground">
          No topic data yet.
        </p>
      ) : (
        <ul className="m-0 list-none space-y-3 p-0">
          {data.kcStats.map((k) => (
            <li
              key={k.kcId}
              className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-3 text-sm sm:grid-cols-[14rem_1fr_3rem_9rem]"
            >
              <span className="truncate">{k.kcName}</span>
              <Bar
                value={k.avgMastery * 100}
                className={masteryTone(k.avgMastery)}
              />
              <span className="text-right text-xs">
                {formatPercent(k.avgMastery)}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">
                {k.weakStudentCount > 0
                  ? `${k.weakStudentCount} students struggling`
                  : 'No one struggling'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>

    <Card title="Students">
      <p className="m-0 -mt-2 mb-4 text-sm text-muted-foreground">
        Lowest mastery first.
      </p>
      {data.students.length === 0 ? (
        <p className="m-0 py-4 text-center text-sm text-muted-foreground">
          No students in this class yet.
        </p>
      ) : (
        <ul className="m-0 list-none border-t p-0">
          {data.students.map((s) => (
            <StudentRow key={s.studentId} student={s} />
          ))}
        </ul>
      )}
    </Card>
  </div>
);

const ClassAnalyticsPage = () => {
  const { classId = '' } = useParams();
  const navigate = useNavigate();
  const query = useClassAnalytics(classId);
  const state = toAsyncState(query);
  // The overview is already cached when the lecturer came from it, so the class picker costs no extra request.
  const overview = useLecturerAnalytics();

  const options = overview.data?.classes ?? [];
  const current = query.data;
  const pickerClasses =
    current && !options.some((c) => c.classId === classId)
      ? [
          {
            classId,
            className: current.className,
            subjectCode: current.classCode,
          },
          ...options,
        ]
      : options;

  return (
    <div>
      <PageHeader
        title={current?.className ?? 'Class analytics'}
        subtitle="Which topics are weak and who needs help."
        actions={
          pickerClasses.length > 0 && (
            <AnalyticsClassSelect
              classes={pickerClasses}
              value={classId}
              onChange={(id) => void navigate(analyticsPath(id))}
            />
          )
        }
      />
      <AsyncView
        state={state}
        empty={
          <EmptyState
            title="No analytics yet"
            description="Data appears once students start practising."
          />
        }
      >
        {(data) => <ClassContent data={data} />}
      </AsyncView>
    </div>
  );
};

export default ClassAnalyticsPage;