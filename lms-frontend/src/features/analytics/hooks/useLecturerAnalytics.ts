import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { analyticsService } from '../api/analytics.service';
import { analyticsKeys } from '../api/queryKeys';

/** Overview of every class the lecturer teaches. Pass no `semesterId` for the newest semester. */
export const useLecturerAnalytics = (semesterId?: string) =>
  useQuery({
    queryKey: analyticsKeys.overview(semesterId),
    queryFn: () => analyticsService.getLecturerAnalytics(semesterId),
    // Switching semester keeps the old numbers on screen instead of flashing a spinner.
    placeholderData: keepPreviousData,
  });