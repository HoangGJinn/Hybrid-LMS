import type { AnalyticsClassSummary } from '../types/analytics.types';

/** Jumps between classes without going back to the overview. Options come from the overview, so no extra request is needed. */
export const AnalyticsClassSelect = ({
  classes,
  value,
  onChange,
}: {
  classes: Pick<AnalyticsClassSummary, 'classId' | 'className' | 'subjectCode'>[];
  value: string;
  onChange: (classId: string) => void;
}) => (
  <select
    aria-label="Select class"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="h-9 max-w-full rounded-md border bg-card px-3 text-sm"
  >
    {classes.map((c) => (
      <option key={c.classId} value={c.classId}>
        {c.className} · {c.subjectCode}
      </option>
    ))}
  </select>
);