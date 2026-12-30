import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type {
  LecturerScoreDistribution,
  ScoreDistributionBucket,
} from '../types/lecturer-dashboard.types';
import { LecturerScoreDistributionCard } from './LecturerScoreDistributionCard';

const buckets = (counts: number[]): ScoreDistributionBucket[] => [
  { bucket: '<5', count: counts[0] ?? 0 },
  { bucket: '5-6.5', count: counts[1] ?? 0 },
  { bucket: '6.5-8', count: counts[2] ?? 0 },
  { bucket: '8-9', count: counts[3] ?? 0 },
  { bucket: '9-10', count: counts[4] ?? 0 },
];

const makeDistribution = (): LecturerScoreDistribution => ({
  overall: buckets([2, 0, 0, 4, 2]),
  bySemester: {
    'sem-1': buckets([1, 0, 0, 3, 1]),
    'sem-2': buckets([1, 0, 0, 1, 1]),
    'sem-empty': buckets([0, 0, 0, 0, 0]),
  },
  byClass: {
    c1: buckets([1, 0, 0, 2, 0]),
    c2: buckets([0, 0, 0, 1, 1]),
    c3: buckets([1, 0, 0, 1, 1]),
  },
  semesters: [
    { id: 'sem-1', semesterCode: 'HK1-2026', name: 'Fall 2026' },
    { id: 'sem-2', semesterCode: 'HK2-2025', name: 'Spring 2026' },
    { id: 'sem-empty', semesterCode: 'HK1-2025', name: 'Empty Term' },
  ],
  classes: [
    { id: 'c1', classCode: 'CS101', name: 'Intro', semesterId: 'sem-1' },
    { id: 'c2', classCode: 'CS102', name: 'DS', semesterId: 'sem-1' },
    { id: 'c3', classCode: 'CS201', name: 'Algo', semesterId: 'sem-2' },
  ],
});

describe('LecturerScoreDistributionCard', () => {
  it('renders semester and class filter dropdowns side by side', () => {
    render(<LecturerScoreDistributionCard distribution={makeDistribution()} />);

    const semesterSelect = screen.getByLabelText(
      'Filter score distribution by semester',
    );
    const classSelect = screen.getByLabelText(
      'Filter score distribution by class',
    );

    expect(semesterSelect).toHaveValue('ALL');
    expect(classSelect).toHaveValue('ALL');
    expect(
      within(semesterSelect).getByRole('option', { name: 'All semesters' }),
    ).toBeInTheDocument();
    expect(
      within(classSelect).getByRole('option', { name: 'All classes' }),
    ).toBeInTheDocument();
    expect(screen.getByText('8 graded, 75% pass')).toBeInTheDocument();
  });

  it('filters histogram and class options by selected semester and resets class on semester change', async () => {
    const user = userEvent.setup();
    render(<LecturerScoreDistributionCard distribution={makeDistribution()} />);

    const semesterSelect = screen.getByLabelText(
      'Filter score distribution by semester',
    );
    const classSelect = screen.getByLabelText(
      'Filter score distribution by class',
    );

    await user.selectOptions(semesterSelect, 'sem-1');
    expect(screen.getByText('5 graded, 80% pass')).toBeInTheDocument();
    expect(
      within(classSelect).getByRole('option', { name: 'CS101' }),
    ).toBeInTheDocument();
    expect(
      within(classSelect).getByRole('option', { name: 'CS102' }),
    ).toBeInTheDocument();
    expect(
      within(classSelect).queryByRole('option', { name: 'CS201' }),
    ).not.toBeInTheDocument();

    await user.selectOptions(classSelect, 'c1');
    expect(screen.getByText('3 graded, 67% pass')).toBeInTheDocument();

    await user.selectOptions(semesterSelect, 'sem-2');
    expect(classSelect).toHaveValue('ALL');
    expect(screen.getByText('3 graded, 67% pass')).toBeInTheDocument();
    expect(
      within(classSelect).getByRole('option', { name: 'CS201' }),
    ).toBeInTheDocument();
    expect(
      within(classSelect).queryByRole('option', { name: 'CS101' }),
    ).not.toBeInTheDocument();
  });

  it('shows empty state when selected semester has 0 graded scores', async () => {
    const user = userEvent.setup();
    render(<LecturerScoreDistributionCard distribution={makeDistribution()} />);

    await user.selectOptions(
      screen.getByLabelText('Filter score distribution by semester'),
      'sem-empty',
    );
    expect(
      screen.getByText('0 graded scores recorded yet.'),
    ).toBeInTheDocument();
  });
});
