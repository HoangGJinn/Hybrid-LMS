import { Injectable } from '@nestjs/common';
import {
  LecturerDashboardRepository,
  type LecturerScheduleCandidateRow,
  type LecturerScoreBucketRow,
} from '../repositories/lecturer-dashboard.repository.js';
import type {
  LecturerAttentionAssignmentItem,
  LecturerAttentionClassItem,
  LecturerDashboardOverview,
  LecturerDashboardSemesterOption,
  LecturerScoreClassOption,
  LecturerScoreDistribution,
  LecturerTrendRangeQuery,
  LecturerUpcomingEventItem,
  ScoreBucketLabel,
  ScoreDistributionBucket,
} from '../types/lecturer-dashboard-overview.type.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const OVERDUE_GRADING_MS = 48 * 60 * 60 * 1000;
const RECENT_CLOSED_DAYS = 7;
const DUE_SOON_HOURS = 48;
const ACTIVE_WINDOW_DAYS = 7;
const UPCOMING_WINDOW_DAYS = 7;
const ATTENTION_LIMIT = 6;
const UPCOMING_LIMIT = 8;

export const ALLOWED_TREND_DAYS = [7, 14, 30] as const;
export const DEFAULT_TREND_DAYS = 14;
export const MAX_TREND_RANGE_DAYS = 366;
export const SCORE_BUCKETS: readonly ScoreBucketLabel[] = [
  '<5',
  '5-6.5',
  '6.5-8',
  '8-9',
  '9-10',
];

const toVietnamDateKey = (date: Date): string =>
  new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

const parseDateKey = (raw?: string): string | undefined => {
  const value = raw?.trim();
  if (!value || !DATE_KEY_PATTERN.test(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    return undefined;
  }
  return value;
};

const startOfVietnamDateKey = (dateKey: string): Date =>
  new Date(`${dateKey}T00:00:00.000+07:00`);

const addDaysToDateKey = (dateKey: string, deltaDays: number): string =>
  toVietnamDateKey(
    new Date(startOfVietnamDateKey(dateKey).getTime() + deltaDays * DAY_MS),
  );

const countInclusiveDays = (fromKey: string, toKey: string): number =>
  Math.round(
    (startOfVietnamDateKey(toKey).getTime() -
      startOfVietnamDateKey(fromKey).getTime()) /
      DAY_MS,
  ) + 1;

const normalizeTrendDays = (days: number | undefined): number =>
  (ALLOWED_TREND_DAYS as readonly number[]).includes(days ?? -1)
    ? (days as number)
    : DEFAULT_TREND_DAYS;

interface ResolvedTrendRange {
  readonly fromKey: string;
  readonly toKey: string;
  readonly trendFrom: Date;
  readonly trendToExclusive: Date;
  readonly dayCount: number;
}

const resolveTrendRange = (
  now: Date,
  range?: LecturerTrendRangeQuery,
): ResolvedTrendRange => {
  const todayKey = toVietnamDateKey(now);
  const rawFrom = parseDateKey(range?.from);
  const rawTo = parseDateKey(range?.to);
  let fromKey: string;
  let toKey: string;

  if (rawFrom && rawTo) {
    [fromKey, toKey] = rawFrom > rawTo ? [rawTo, rawFrom] : [rawFrom, rawTo];
    if (countInclusiveDays(fromKey, toKey) > MAX_TREND_RANGE_DAYS) {
      fromKey = addDaysToDateKey(toKey, -(MAX_TREND_RANGE_DAYS - 1));
    }
  } else if (rawFrom) {
    fromKey = rawFrom;
    toKey = rawFrom > todayKey ? rawFrom : todayKey;
    if (countInclusiveDays(fromKey, toKey) > MAX_TREND_RANGE_DAYS) {
      toKey = addDaysToDateKey(fromKey, MAX_TREND_RANGE_DAYS - 1);
    }
  } else if (rawTo) {
    toKey = rawTo;
    fromKey = addDaysToDateKey(toKey, -(DEFAULT_TREND_DAYS - 1));
  } else {
    const trendDays = normalizeTrendDays(range?.days);
    toKey = todayKey;
    fromKey = addDaysToDateKey(todayKey, -(trendDays - 1));
  }

  const trendFrom = startOfVietnamDateKey(fromKey);
  const trendToExclusive = new Date(
    startOfVietnamDateKey(toKey).getTime() + DAY_MS,
  );
  const dayCount = Math.round(
    (trendToExclusive.getTime() - trendFrom.getTime()) / DAY_MS,
  );
  return { fromKey, toKey, trendFrom, trendToExclusive, dayCount };
};

const toMs = (d: Date | string): number =>
  d instanceof Date ? d.getTime() : new Date(d).getTime();

const buildHistogram = (
  counts: Map<ScoreBucketLabel, number>,
): ScoreDistributionBucket[] =>
  SCORE_BUCKETS.map((bucket) => ({
    bucket,
    count: counts.get(bucket) ?? 0,
  }));

const incrementGroupedBucket = (
  groups: Map<string, Map<ScoreBucketLabel, number>>,
  key: string,
  bucket: ScoreBucketLabel,
  count: number,
): void => {
  let map = groups.get(key);
  if (!map) {
    map = new Map<ScoreBucketLabel, number>();
    groups.set(key, map);
  }
  map.set(bucket, (map.get(bucket) ?? 0) + count);
};

const buildGroupedHistograms = (
  groups: Map<string, Map<ScoreBucketLabel, number>>,
  seedKeys: readonly string[] = [],
): Record<string, ScoreDistributionBucket[]> => {
  const result: Record<string, ScoreDistributionBucket[]> = {};
  for (const key of seedKeys) {
    result[key] = buildHistogram(groups.get(key) ?? new Map());
  }
  for (const [key, map] of groups.entries()) {
    result[key] ??= buildHistogram(map);
  }
  return result;
};

const buildScoreDistribution = (
  rows: LecturerScoreBucketRow[],
  semesters: LecturerDashboardSemesterOption[],
  classes: LecturerScoreClassOption[],
): LecturerScoreDistribution => {
  const overallMap = new Map<ScoreBucketLabel, number>();
  const bySemesterMap = new Map<string, Map<ScoreBucketLabel, number>>();
  const byClassMap = new Map<string, Map<ScoreBucketLabel, number>>();

  for (const row of rows) {
    overallMap.set(row.bucket, (overallMap.get(row.bucket) ?? 0) + row.count);
    if (row.semesterId) {
      incrementGroupedBucket(bySemesterMap, row.semesterId, row.bucket, row.count);
    }
    incrementGroupedBucket(byClassMap, row.classId, row.bucket, row.count);
  }

  return {
    overall: buildHistogram(overallMap),
    bySemester: buildGroupedHistograms(
      bySemesterMap,
      semesters.map((s) => s.id),
    ),
    byClass: buildGroupedHistograms(byClassMap),
    semesters,
    classes,
  };
};

const extractUpcomingEvents = (
  candidates: LecturerScheduleCandidateRow[],
  nowMs: number,
  upcomingToMs: number,
): LecturerUpcomingEventItem[] =>
  candidates
    .filter((ev) => {
      const endMs = toMs(ev.endAt);
      const startMs = toMs(ev.startAt);
      if (endMs < nowMs) return false;
      return ev.kind === 'exam'
        ? startMs <= upcomingToMs
        : endMs <= upcomingToMs;
    })
    .sort((a, b) => {
      const aLiveExam = a.kind === 'exam' && a.isLive ? 0 : 1;
      const bLiveExam = b.kind === 'exam' && b.isLive ? 0 : 1;
      if (aLiveExam !== bLiveExam) return aLiveExam - bLiveExam;
      const aSortTime = toMs(a.kind === 'exam' ? a.startAt : a.endAt);
      const bSortTime = toMs(b.kind === 'exam' ? b.startAt : b.endAt);
      return aSortTime - bSortTime;
    })
    .slice(0, UPCOMING_LIMIT);

const extractLowSubmissionAssignments = (
  candidates: LecturerScheduleCandidateRow[],
  nowMs: number,
  recentClosedMs: number,
  dueSoonMs: number,
): { items: LecturerAttentionAssignmentItem[]; totalCount: number } => {
  const matched = candidates
    .filter((ev) => {
      if (ev.kind !== 'assignment') return false;
      const startMs = toMs(ev.startAt);
      const endMs = toMs(ev.endAt);
      return (
        startMs <= nowMs &&
        endMs >= recentClosedMs &&
        endMs <= dueSoonMs &&
        ev.studentCount > 0 &&
        ev.submittedCount * 2 < ev.studentCount
      );
    })
    .sort((a, b) => toMs(a.endAt) - toMs(b.endAt))
    .map((ev) => ({
      assignmentId: ev.sourceId,
      classId: ev.classId,
      classCode: ev.classCode,
      title: ev.title,
      endAt: ev.endAt,
      submittedCount: ev.submittedCount,
      studentCount: ev.studentCount,
    }));

  return {
    items: matched.slice(0, ATTENTION_LIMIT),
    totalCount: matched.length,
  };
};

@Injectable()
export class LecturerDashboardService {
  constructor(private readonly repo: LecturerDashboardRepository) {}

  async getOverview(
    lecturerId: string,
    now: Date = new Date(),
    range?: LecturerTrendRangeQuery,
  ): Promise<LecturerDashboardOverview> {
    const { fromKey, toKey, trendFrom, trendToExclusive, dayCount } =
      resolveTrendRange(now, range);
    const activeSince = new Date(now.getTime() - ACTIVE_WINDOW_DAYS * DAY_MS);
    const overdueCutoff = new Date(now.getTime() - OVERDUE_GRADING_MS);
    const recentClosedCutoff = new Date(
      now.getTime() - RECENT_CLOSED_DAYS * DAY_MS,
    );
    const dueSoonCutoff = new Date(
      now.getTime() + DUE_SOON_HOURS * 60 * 60 * 1000,
    );
    const upcomingTo = new Date(now.getTime() + UPCOMING_WINDOW_DAYS * DAY_MS);

    const [
      classesSummary,
      scheduleCandidates,
      gradingOverview,
      analyticsAndAtRisk,
    ] = await Promise.all([
      this.repo.findClassesAndSummary(lecturerId, activeSince, now),
      this.repo.findScheduleAndLowSubmissions(
        lecturerId,
        now,
        recentClosedCutoff,
        dueSoonCutoff,
        upcomingTo,
      ),
      this.repo.findGradingOverview(lecturerId, overdueCutoff),
      this.repo.findAnalyticsAndAtRisk(
        lecturerId,
        now,
        activeSince,
        trendFrom,
        trendToExclusive,
      ),
    ]);

    const nowMs = now.getTime();
    const upcomingEvents = extractUpcomingEvents(
      scheduleCandidates,
      nowMs,
      upcomingTo.getTime(),
    );
    const lowSubmissionAssignments = extractLowSubmissionAssignments(
      scheduleCandidates,
      nowMs,
      recentClosedCutoff.getTime(),
      dueSoonCutoff.getTime(),
    );

    const unconfiguredAll: LecturerAttentionClassItem[] = classesSummary.classes
      .filter((c) => c.studentCount === 0 || c.itemCount === 0)
      .map((c) => ({
        id: c.id,
        classCode: c.classCode,
        name: c.name,
        studentCount: c.studentCount,
        itemCount: c.itemCount,
      }))
      .sort((a, b) => a.classCode.localeCompare(b.classCode));

    const byDate = new Map(analyticsAndAtRisk.trend.map((r) => [r.date, r]));
    const submissionsByDay = Array.from({ length: dayCount }, (_, index) => {
      const date = toVietnamDateKey(
        new Date(trendFrom.getTime() + index * DAY_MS),
      );
      const row = byDate.get(date);
      return {
        date,
        submitted: row?.submitted ?? 0,
        graded: row?.graded ?? 0,
      };
    });

    const submissionRatePercent =
      classesSummary.expectedSubmissionCount > 0
        ? Math.min(
            100,
            Math.round(
              (classesSummary.submittedCount /
                classesSummary.expectedSubmissionCount) *
                100,
            ),
          )
        : 0;

    const upcomingExams7dCount = upcomingEvents.filter(
      (e) => e.kind === 'exam',
    ).length;
    const upcomingAssignments7dCount =
      upcomingEvents.length - upcomingExams7dCount;
    const liveExamsCount = upcomingEvents.filter(
      (e) => e.kind === 'exam' && e.isLive,
    ).length;

    return {
      summary: {
        activeClassCount: classesSummary.activeClassCount,
        endedClassCount: classesSummary.endedClassCount,
        totalStudents: classesSummary.totalStudents,
        activeStudents7dCount: classesSummary.activeStudents7dCount,
        pendingGradingCount:
          gradingOverview.pendingExamsCount +
          gradingOverview.pendingAssignmentsCount,
        pendingExamsCount: gradingOverview.pendingExamsCount,
        pendingAssignmentsCount: gradingOverview.pendingAssignmentsCount,
        oldestPendingSubmittedAt: gradingOverview.oldestPendingSubmittedAt,
        overdueGrading48hCount: gradingOverview.overdueGrading48hCount,
        submissionRatePercent,
        submittedCount: classesSummary.submittedCount,
        expectedSubmissionCount: classesSummary.expectedSubmissionCount,
        upcoming7dCount: upcomingEvents.length,
        upcomingExams7dCount,
        upcomingAssignments7dCount,
        liveExamsCount,
      },
      attention: {
        overdueGrading48hCount: gradingOverview.overdueGrading48hCount,
        lowSubmissionAssignments: lowSubmissionAssignments.items,
        lowSubmissionAssignmentsCount: lowSubmissionAssignments.totalCount,
        unconfiguredClasses: unconfiguredAll.slice(0, ATTENTION_LIMIT),
        unconfiguredClassesCount: unconfiguredAll.length,
      },
      trends: {
        days: dayCount,
        from: fromKey,
        to: toKey,
        submissionsByDay,
      },
      upcomingEvents,
      classes: classesSummary.classes,
      gradingQueue: gradingOverview.gradingQueue,
      scoreDistribution: buildScoreDistribution(
        analyticsAndAtRisk.scoreBuckets,
        analyticsAndAtRisk.scoreSemesters,
        analyticsAndAtRisk.scoreClasses,
      ),
      atRiskStudents: analyticsAndAtRisk.atRiskStudents,
    };
  }
}
