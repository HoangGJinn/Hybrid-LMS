import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LecturerDashboardRepository } from '../repositories/lecturer-dashboard.repository.js';
import {
  LecturerDashboardService,
  MAX_TREND_RANGE_DAYS,
} from './lecturer-dashboard.service.js';

describe('LecturerDashboardService', () => {
  let service: LecturerDashboardService;
  let mockRepo: Partial<
    Record<keyof LecturerDashboardRepository, ReturnType<typeof vi.fn>>
  >;

  beforeEach(() => {
    mockRepo = {
      findClassesAndSummary: vi.fn().mockResolvedValue({
        activeClassCount: 3,
        endedClassCount: 1,
        totalStudents: 90,
        activeStudents7dCount: 64,
        submittedCount: 150,
        expectedSubmissionCount: 200,
        classes: [
          {
            id: 'c1',
            classCode: 'CS101',
            name: 'Intro',
            subjectCode: 'CS101',
            subjectName: 'CS',
            semesterCode: 'HK1-2026',
            studentCount: 30,
            activeStudents7dCount: 25,
            itemCount: 8,
            completionRatePercent: 80,
            submissionRatePercent: 75,
            avgScore: 8.2,
            pendingGradingCount: 2,
          },
          {
            id: 'c2',
            classCode: 'CS102',
            name: 'Empty Class',
            subjectCode: 'CS102',
            subjectName: 'DS',
            semesterCode: 'HK1-2026',
            studentCount: 0,
            activeStudents7dCount: 0,
            itemCount: 0,
            completionRatePercent: 0,
            submissionRatePercent: 0,
            avgScore: null,
            pendingGradingCount: 0,
          },
        ],
      }),
      findScheduleAndLowSubmissions: vi.fn().mockResolvedValue([
        {
          id: 'exam:e1',
          kind: 'exam',
          sourceId: 'e1',
          classId: 'c1',
          classCode: 'CS101',
          className: 'Intro',
          title: 'Midterm',
          startAt: new Date('2026-11-23T12:00:00Z'),
          endAt: new Date('2026-11-23T14:00:00Z'),
          durationMinutes: 60,
          isLive: true,
          submittedCount: 10,
          studentCount: 30,
        },
        {
          id: 'assignment:a1:c1',
          kind: 'assignment',
          sourceId: 'a1',
          classId: 'c1',
          classCode: 'CS101',
          className: 'Intro',
          title: 'Low Submission Lab',
          startAt: new Date('2026-11-20T00:00:00Z'),
          endAt: new Date('2026-11-24T12:00:00Z'),
          durationMinutes: null,
          isLive: true,
          submittedCount: 5,
          studentCount: 30,
        },
      ]),
      findGradingOverview: vi.fn().mockResolvedValue({
        pendingExamsCount: 4,
        pendingAssignmentsCount: 6,
        overdueGrading48hCount: 2,
        oldestPendingSubmittedAt: new Date('2026-11-20T09:00:00Z'),
        gradingQueue: [],
      }),
      findAnalyticsAndAtRisk: vi.fn().mockResolvedValue({
        trend: [{ date: '2026-11-23', submitted: 12, graded: 8 }],
        scoreBuckets: [
          { classId: 'c1', semesterId: 'sem-1', bucket: '8-9', count: 10 },
          { classId: 'c2', semesterId: 'sem-1', bucket: '8-9', count: 5 },
          { classId: 'c1', semesterId: 'sem-1', bucket: '<5', count: 2 },
        ],
        scoreSemesters: [
          { id: 'sem-1', semesterCode: 'HK1-2026', name: 'Fall 2026' },
          { id: 'sem-2', semesterCode: 'HK2-2025', name: 'Spring 2026' },
        ],
        scoreClasses: [
          { id: 'c1', classCode: 'CS101', name: 'Intro', semesterId: 'sem-1' },
          {
            id: 'c2',
            classCode: 'CS102',
            name: 'Empty Class',
            semesterId: 'sem-1',
          },
          {
            id: 'c3',
            classCode: 'CS201',
            name: 'Past Class',
            semesterId: 'sem-2',
          },
        ],
        atRiskStudents: [],
      }),
    };
    service = new LecturerDashboardService(
      mockRepo as unknown as LecturerDashboardRepository,
    );
  });

  it('aggregates summary metrics, attention checks, and score distribution buckets', async () => {
    const overview = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { days: 14 },
    );

    expect(overview.summary).toMatchObject({
      activeClassCount: 3,
      endedClassCount: 1,
      totalStudents: 90,
      activeStudents7dCount: 64,
      pendingGradingCount: 10,
      pendingExamsCount: 4,
      pendingAssignmentsCount: 6,
      overdueGrading48hCount: 2,
      submissionRatePercent: 75,
      upcoming7dCount: 2,
      upcomingExams7dCount: 1,
      upcomingAssignments7dCount: 1,
      liveExamsCount: 1,
    });
    expect(overview.attention.unconfiguredClassesCount).toBe(1);
    expect(overview.attention.unconfiguredClasses[0]?.classCode).toBe('CS102');
    expect(overview.attention.lowSubmissionAssignmentsCount).toBe(1);
    expect(overview.attention.lowSubmissionAssignments[0]?.assignmentId).toBe(
      'a1',
    );
    expect(overview.scoreDistribution.overall).toEqual([
      { bucket: '<5', count: 2 },
      { bucket: '5-6.5', count: 0 },
      { bucket: '6.5-8', count: 0 },
      { bucket: '8-9', count: 15 },
      { bucket: '9-10', count: 0 },
    ]);
    expect(overview.scoreDistribution.bySemester['sem-1']).toEqual([
      { bucket: '<5', count: 2 },
      { bucket: '5-6.5', count: 0 },
      { bucket: '6.5-8', count: 0 },
      { bucket: '8-9', count: 15 },
      { bucket: '9-10', count: 0 },
    ]);
    expect(overview.scoreDistribution.bySemester['sem-2']).toEqual([
      { bucket: '<5', count: 0 },
      { bucket: '5-6.5', count: 0 },
      { bucket: '6.5-8', count: 0 },
      { bucket: '8-9', count: 0 },
      { bucket: '9-10', count: 0 },
    ]);
    expect(overview.scoreDistribution.semesters).toHaveLength(2);
    expect(overview.scoreDistribution.classes).toHaveLength(3);
    expect(overview.scoreDistribution.byClass.c1).toContainEqual({
      bucket: '<5',
      count: 2,
    });
  });

  it('zero-fills submission trend and falls back to 14 days for unsupported windows', async () => {
    const overview = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { days: 99 },
    );

    expect(overview.trends.days).toBe(14);
    expect(overview.trends.from).toBe('2026-11-10');
    expect(overview.trends.to).toBe('2026-11-23');
    expect(overview.trends.submissionsByDay).toHaveLength(14);
    expect(overview.trends.submissionsByDay.at(-1)).toEqual({
      date: '2026-11-23',
      submitted: 12,
      graded: 8,
    });
    expect(overview.trends.submissionsByDay[0]).toEqual({
      date: '2026-11-10',
      submitted: 0,
      graded: 0,
    });
  });

  it('supports custom from/to date ranges and passes inclusive Vietnam bounds to repository', async () => {
    mockRepo.findAnalyticsAndAtRisk!.mockResolvedValue({
      trend: [{ date: '2026-11-03', submitted: 5, graded: 2 }],
      scoreBuckets: [],
      scoreSemesters: [],
      scoreClasses: [],
      atRiskStudents: [],
    });

    const overview = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { from: '2026-11-01', to: '2026-11-05' },
    );

    expect(overview.trends.days).toBe(5);
    expect(overview.trends.from).toBe('2026-11-01');
    expect(overview.trends.to).toBe('2026-11-05');
    expect(overview.trends.submissionsByDay).toEqual([
      { date: '2026-11-01', submitted: 0, graded: 0 },
      { date: '2026-11-02', submitted: 0, graded: 0 },
      { date: '2026-11-03', submitted: 5, graded: 2 },
      { date: '2026-11-04', submitted: 0, graded: 0 },
      { date: '2026-11-05', submitted: 0, graded: 0 },
    ]);
    expect(mockRepo.findAnalyticsAndAtRisk).toHaveBeenCalledWith(
      'lec-1',
      expect.any(Date),
      expect.any(Date),
      new Date('2026-11-01T00:00:00.000+07:00'),
      new Date('2026-11-06T00:00:00.000+07:00'),
    );
  });

  it('swaps inverted from/to bounds and handles single-day ranges', async () => {
    const inverted = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { from: '2026-11-10', to: '2026-11-08' },
    );
    expect(inverted.trends.from).toBe('2026-11-08');
    expect(inverted.trends.to).toBe('2026-11-10');
    expect(inverted.trends.days).toBe(3);

    const singleDay = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { from: '2026-11-23', to: '2026-11-23' },
    );
    expect(singleDay.trends.days).toBe(1);
    expect(singleDay.trends.submissionsByDay).toEqual([
      { date: '2026-11-23', submitted: 12, graded: 8 },
    ]);
  });

  it('clamps ranges exceeding MAX_TREND_RANGE_DAYS and rejects invalid calendar dates', async () => {
    const clamped = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { from: '2024-01-01', to: '2026-11-23' },
    );
    expect(clamped.trends.days).toBe(MAX_TREND_RANGE_DAYS);
    expect(clamped.trends.to).toBe('2026-11-23');
    expect(clamped.trends.submissionsByDay).toHaveLength(MAX_TREND_RANGE_DAYS);

    const invalid = await service.getOverview(
      'lec-1',
      new Date('2026-11-23T13:00:00Z'),
      { from: '2026-02-31', to: '2026-13-01' },
    );
    expect(invalid.trends.days).toBe(14);
    expect(invalid.trends.from).toBe('2026-11-10');
    expect(invalid.trends.to).toBe('2026-11-23');
  });

  it('handles zero expected submissions without dividing by zero', async () => {
    mockRepo.findClassesAndSummary!.mockResolvedValue({
      activeClassCount: 0,
      endedClassCount: 0,
      totalStudents: 0,
      activeStudents7dCount: 0,
      submittedCount: 0,
      expectedSubmissionCount: 0,
      classes: [],
    });

    const overview = await service.getOverview('lec-1');
    expect(overview.summary.submissionRatePercent).toBe(0);
  });
});
