import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LecturerSubmissionTrendCard } from './LecturerSubmissionTrendCard';

describe('LecturerSubmissionTrendCard', () => {
  it('renders free From/To date pickers without fixed range buttons', () => {
    render(
      <LecturerSubmissionTrendCard
        points={[
          { date: '2026-11-01', submitted: 2, graded: 1 },
          { date: '2026-11-02', submitted: 3, graded: 2 },
        ]}
        range={{ from: '2026-11-01', to: '2026-11-02' }}
        onRangeChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('From date')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('To date')).toHaveValue('2026-11-02');
    expect(screen.queryByRole('button', { name: '7d' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '14d' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '30d' })).not.toBeInTheDocument();
  });

  it('emits normalized ranges when changing From or To date across the opposite bound', () => {
    const onRangeChange = vi.fn();
    render(
      <LecturerSubmissionTrendCard
        points={[
          { date: '2026-11-05', submitted: 1, graded: 0 },
          { date: '2026-11-10', submitted: 2, graded: 1 },
        ]}
        range={{ from: '2026-11-05', to: '2026-11-10' }}
        onRangeChange={onRangeChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('From date'), {
      target: { value: '2026-11-15' },
    });
    expect(onRangeChange).toHaveBeenNthCalledWith(1, {
      from: '2026-11-15',
      to: '2026-11-15',
    });

    fireEvent.change(screen.getByLabelText('To date'), {
      target: { value: '2026-11-01' },
    });
    expect(onRangeChange).toHaveBeenNthCalledWith(2, {
      from: '2026-11-01',
      to: '2026-11-01',
    });
  });

  it('renders visible point markers for a single-day dataset', () => {
    render(
      <LecturerSubmissionTrendCard
        points={[{ date: '2026-11-08', submitted: 4, graded: 2 }]}
        range={{ from: '2026-11-08', to: '2026-11-08' }}
        onRangeChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('trend-single-submitted-point')).toBeInTheDocument();
    expect(screen.getByTestId('trend-single-graded-point')).toBeInTheDocument();
  });

  it('displays the chosen date or date range in empty state copy', () => {
    const { rerender } = render(
      <LecturerSubmissionTrendCard
        points={[{ date: '2026-11-08', submitted: 0, graded: 0 }]}
        range={{ from: '2026-11-08', to: '2026-11-08' }}
        onRangeChange={vi.fn()}
      />,
    );

    expect(
      screen.getByText('0 submissions or grading events on 08/11/2026.'),
    ).toBeInTheDocument();

    rerender(
      <LecturerSubmissionTrendCard
        points={[
          { date: '2026-11-01', submitted: 0, graded: 0 },
          { date: '2026-11-10', submitted: 0, graded: 0 },
        ]}
        range={{ from: '2026-11-01', to: '2026-11-10' }}
        onRangeChange={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        '0 submissions or grading events from 01/11/2026 to 10/11/2026.',
      ),
    ).toBeInTheDocument();
  });
});
