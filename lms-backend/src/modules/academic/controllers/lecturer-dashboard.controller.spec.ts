import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../../../common/enums/role.enum.js';
import type { LecturerDashboardService } from '../services/lecturer-dashboard.service.js';
import type { LecturerDashboardOverview } from '../types/lecturer-dashboard-overview.type.js';
import { LecturerDashboardController } from './lecturer-dashboard.controller.js';

describe('LecturerDashboardController', () => {
  let controller: LecturerDashboardController;
  let mockService: Partial<
    Record<keyof LecturerDashboardService, ReturnType<typeof vi.fn>>
  >;
  const lecturer = {
    id: 'lec-1',
    email: 'lec@school.edu.vn',
    role: Role.LECTURER,
  };

  beforeEach(() => {
    mockService = {
      getOverview: vi
        .fn()
        .mockResolvedValue({} as LecturerDashboardOverview),
    };
    controller = new LecturerDashboardController(
      mockService as unknown as LecturerDashboardService,
    );
  });

  it('forwards authenticated lecturer id and parses valid days', async () => {
    await controller.getOverview(lecturer, '30');
    expect(mockService.getOverview).toHaveBeenCalledWith(
      'lec-1',
      expect.any(Date),
      { days: 30, from: undefined, to: undefined },
    );
  });

  it('forwards trimmed from and to date range parameters', async () => {
    await controller.getOverview(lecturer, undefined, ' 2026-11-01 ', '2026-11-15');
    expect(mockService.getOverview).toHaveBeenCalledWith(
      'lec-1',
      expect.any(Date),
      { days: undefined, from: '2026-11-01', to: '2026-11-15' },
    );
  });

  it('passes undefined when days, from, or to are omitted or non-numeric', async () => {
    await controller.getOverview(lecturer);
    await controller.getOverview(lecturer, '7abc', '  ', '');
    expect(mockService.getOverview).toHaveBeenNthCalledWith(
      1,
      'lec-1',
      expect.any(Date),
      { days: undefined, from: undefined, to: undefined },
    );
    expect(mockService.getOverview).toHaveBeenNthCalledWith(
      2,
      'lec-1',
      expect.any(Date),
      { days: undefined, from: undefined, to: undefined },
    );
  });
});
