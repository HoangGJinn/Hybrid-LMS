import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { lecturerDashboardService } from '../api/lecturer-dashboard.service';
import type { LecturerTrendDateRange } from '../types/lecturer-dashboard.types';

export const LECTURER_DASHBOARD_REFRESH_SECONDS = 60;

export const lecturerDashboardKeys = {
  all: ['lecturer-dashboard'] as const,
  overview: (range: LecturerTrendDateRange) =>
    [...lecturerDashboardKeys.all, 'overview', range.from, range.to] as const,
};

/** Aggregated lecturer overview with silent background refresh every 60s. */
export const useLecturerDashboard = (range: LecturerTrendDateRange) =>
  useQuery({
    queryKey: lecturerDashboardKeys.overview(range),
    queryFn: () => lecturerDashboardService.getOverview(range),
    enabled: Boolean(range.from && range.to),
    placeholderData: keepPreviousData,
    refetchInterval: LECTURER_DASHBOARD_REFRESH_SECONDS * 1000,
  });
