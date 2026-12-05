import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../../../common/enums/role.enum.js';
import type { ClassAccessPolicy } from '../policies/class-access.policy.js';
import type {
  AnalyticsEnrollmentRow,
  LecturerAnalyticsRepository,
} from '../repositories/lecturer-analytics.repository.js';
import { LecturerAnalyticsService } from './lecturer-analytics.service.js';

const NOW = new Date('2026-12-05T12:00:00.000Z');

const enrollment = (
  classId: string,
  classCode: string,
  studentId: string | null,
  fullName: string | null = null,
  lastSeenAt: Date | null = null,
): AnalyticsEnrollmentRow => ({
  classId,
  className: `Class ${classCode}`,
  classCode,
  subjectCode: 'SUB',
  studentId,
  studentCode: studentId ? `code-${studentId}` : null,
  fullName,
  lastSeenAt,
});

const mastery = (
  classId: string,
  studentId: string,
  kcId: string,
  pMastery: number,
) => ({ classId, studentId, kcId, kcName: `KC ${kcId}`, pMastery });

describe('LecturerAnalyticsService', () => {
  let service: LecturerAnalyticsService;
  let repo: Record<keyof LecturerAnalyticsRepository, ReturnType<typeof vi.fn>>;
  let policy: { assertCanManage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repo = {
      findSemesters: vi.fn().mockResolvedValue([{ id: 'sem1', name: 'HK1' }]),
      findLecturerEnrollments: vi.fn().mockResolvedValue([]),
      findClassEnrollments: vi.fn().mockResolvedValue([]),
      findCurrentMastery: vi.fn().mockResolvedValue([]),
      findMasteryAsOf: vi.fn().mockResolvedValue([]),
      findClassHeader: vi.fn(),
    };
    policy = { assertCanManage: vi.fn() };
    service = new LecturerAnalyticsService(
      repo as unknown as LecturerAnalyticsRepository,
      policy as unknown as ClassAccessPolicy,
    );
  });

  describe('getOverview', () => {
    it('returns an empty overview when the lecturer has no semester', async () => {
      repo.findSemesters.mockResolvedValue([]);
      const res = await service.getOverview('lec', undefined, NOW);
      expect(res.semester).toBeNull();
      expect(res.classes).toEqual([]);
      expect(res.summary.avgMastery).toBeNull();
      expect(repo.findLecturerEnrollments).not.toHaveBeenCalled();
    });

    it('falls back to the newest semester when the requested one is unknown', async () => {
      repo.findSemesters.mockResolvedValue([
        { id: 'new', name: 'HK1 2026' },
        { id: 'old', name: 'HK2 2025' },
      ]);
      const res = await service.getOverview('lec', 'does-not-exist', NOW);
      expect(res.semester?.id).toBe('new');
      expect(repo.findLecturerEnrollments).toHaveBeenCalledWith('lec', 'new');
    });

    it('sorts classes weakest first, flags those under 55% and counts at-risk students', async () => {
      repo.findLecturerEnrollments.mockResolvedValue([
        enrollment('c1', 'A', 's1', 'Khoa'),
        enrollment('c1', 'A', 's2', 'Ha'),
        enrollment('c2', 'B', 's3', 'Bao'),
        enrollment('c3', 'C', null), // class without students
      ]);
      repo.findCurrentMastery.mockResolvedValue([
        mastery('c1', 's1', 'k1', 0.2),
        mastery('c1', 's2', 'k1', 0.7),
        mastery('c2', 's3', 'k1', 0.8),
      ]);

      const res = await service.getOverview('lec', 'sem1', NOW);

      expect(res.classes.map((c) => c.classCode)).toEqual(['A', 'B', 'C']);
      const [a, b, c] = res.classes;
      expect(a.avgMastery).toBe(0.45);
      expect(a.needsAttention).toBe(true);
      expect(a.atRiskCount).toBe(1);
      expect(b.needsAttention).toBe(false);
      expect(c.avgMastery).toBeNull();
      expect(c.needsAttention).toBe(false); // no data is not "needs attention"
      expect(res.summary).toMatchObject({
        classCount: 3,
        studentCount: 3,
        studentsAtRisk: 1,
        classesNeedingAttention: 1,
      });
    });

    it('weights the overall average by students, not by class', async () => {
      repo.findLecturerEnrollments.mockResolvedValue([
        enrollment('c1', 'A', 's1', 'One'),
        enrollment('c2', 'B', 's2', 'Two'),
        enrollment('c2', 'B', 's3', 'Three'),
      ]);
      repo.findCurrentMastery.mockResolvedValue([
        mastery('c1', 's1', 'k1', 0.9),
        mastery('c2', 's2', 'k1', 0.3),
        mastery('c2', 's3', 'k1', 0.3),
      ]);
      const res = await service.getOverview('lec', 'sem1', NOW);
      // (0.9 + 0.3 + 0.3) / 3 = 0.5, not (0.9 + 0.3) / 2 = 0.6
      expect(res.summary.avgMastery).toBe(0.5);
    });

    it('lists a student at risk in two classes once, with both classes, and ranks them first', async () => {
      const seen = new Date('2026-11-26T12:00:00.000Z'); // 9 days before NOW
      repo.findLecturerEnrollments.mockResolvedValue([
        enrollment('c1', 'A', 'khoa', 'Tran Minh Khoa', seen),
        enrollment('c2', 'B', 'khoa', 'Tran Minh Khoa', seen),
        enrollment('c2', 'B', 'ha', 'Le Thu Ha'),
      ]);
      repo.findCurrentMastery.mockResolvedValue([
        mastery('c1', 'khoa', 'k1', 0.3),
        mastery('c2', 'khoa', 'k1', 0.21),
        mastery('c2', 'ha', 'k1', 0.1), // lower mastery, but only one class
      ]);

      const res = await service.getOverview('lec', 'sem1', NOW);

      expect(res.summary.studentsAtRisk).toBe(2);
      expect(res.atRiskStudents.map((s) => s.studentId)).toEqual(['khoa', 'ha']);
      const khoa = res.atRiskStudents[0];
      expect(khoa.classes.map((c) => c.classCode)).toEqual(['B', 'A']);
      expect(khoa.mastery).toBe(0.21);
      expect(khoa.daysInactive).toBe(9);
      expect(res.atRiskStudents[1].daysInactive).toBeNull();
    });

    it('reports the weakest topic and the 7-day delta of a class', async () => {
      repo.findLecturerEnrollments.mockResolvedValue([
        enrollment('c1', 'A', 's1', 'One'),
      ]);
      repo.findCurrentMastery.mockResolvedValue([
        mastery('c1', 's1', 'k1', 0.8),
        mastery('c1', 's1', 'k2', 0.2),
      ]);
      repo.findMasteryAsOf.mockResolvedValue([
        { classId: 'c1', studentId: 's1', kcId: 'k1', pMastery: 0.6 },
        { classId: 'c1', studentId: 's1', kcId: 'k2', pMastery: 0.2 },
      ]);

      const res = await service.getOverview('lec', 'sem1', NOW);

      expect(res.classes[0].weakestTopic).toBe('KC k2');
      expect(res.classes[0].avgMastery).toBe(0.5);
      expect(res.classes[0].delta).toBe(0.1); // 0.5 now vs 0.4 a week ago
      expect(repo.findMasteryAsOf).toHaveBeenCalledWith(
        ['c1'],
        new Date('2026-11-28T12:00:00.000Z'),
      );
    });

    it('leaves delta null when there is no history', async () => {
      repo.findLecturerEnrollments.mockResolvedValue([
        enrollment('c1', 'A', 's1', 'One'),
      ]);
      repo.findCurrentMastery.mockResolvedValue([mastery('c1', 's1', 'k1', 0.5)]);
      const res = await service.getOverview('lec', 'sem1', NOW);
      expect(res.classes[0].delta).toBeNull();
    });
  });

  describe('getClassAnalytics', () => {
    const lecturer = { id: 'lec', email: 'l@x.vn', role: Role.LECTURER };
    const header = {
      id: 'c1',
      name: 'Database',
      classCode: 'DB01',
      lecturerId: 'lec',
      isActive: true,
      deletedAt: null,
    };

    it('throws NotFound for a missing or deleted class', async () => {
      repo.findClassHeader.mockResolvedValue(null);
      await expect(
        service.getClassAnalytics('c1', lecturer, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);

      repo.findClassHeader.mockResolvedValue({ ...header, deletedAt: NOW });
      await expect(
        service.getClassAnalytics('c1', lecturer, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lets the access policy reject a lecturer who does not teach the class', async () => {
      repo.findClassHeader.mockResolvedValue(header);
      policy.assertCanManage.mockImplementation(() => {
        throw new Error('forbidden');
      });
      await expect(
        service.getClassAnalytics('c1', lecturer, NOW),
      ).rejects.toThrow('forbidden');
      expect(repo.findClassEnrollments).not.toHaveBeenCalled();
    });

    it('returns weakest KCs first and students lowest mastery first, no-data students last', async () => {
      repo.findClassHeader.mockResolvedValue(header);
      repo.findClassEnrollments.mockResolvedValue([
        enrollment('c1', 'DB01', 's1', 'Ha'),
        enrollment('c1', 'DB01', 's2', 'Khoa'),
        enrollment('c1', 'DB01', 's3', 'Newbie'),
      ]);
      repo.findCurrentMastery.mockResolvedValue([
        mastery('c1', 's1', 'norm', 0.3),
        mastery('c1', 's1', 'sql', 0.5),
        mastery('c1', 's2', 'norm', 0.9),
        mastery('c1', 's2', 'sql', 0.9),
      ]);

      const res = await service.getClassAnalytics('c1', lecturer, NOW);

      expect(res.classCode).toBe('DB01');
      expect(res.studentCount).toBe(3);
      expect(res.kcStats.map((k) => k.kcId)).toEqual(['norm', 'sql']);
      expect(res.kcStats[0]).toMatchObject({ avgMastery: 0.6, weakStudentCount: 1 });
      expect(res.students.map((s) => s.fullName)).toEqual(['Ha', 'Khoa', 'Newbie']);
      expect(res.students[0]).toMatchObject({
        mastery: 0.4,
        atRisk: false, // exactly at the threshold is not below it
        weakestTopic: 'KC norm',
      });
      expect(res.students[2]).toMatchObject({ mastery: null, atRisk: false });
      expect(res.avgMastery).toBe(0.65);
      expect(res.atRiskCount).toBe(0);
    });
  });
});