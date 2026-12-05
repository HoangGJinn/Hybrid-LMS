import { Button } from '@shared/components/ui/button';
import type { AtRiskStudent } from '../types/analytics.types';
import {
  formatLastActive,
  formatPercent,
  initials,
} from '../utils/analytics-format';

/** "Class A · Class B · last active 9 days ago" or, for one class, "Class A · weakest: Topic · 4 days ago". */
const describe = (s: AtRiskStudent): string => {
  const last = formatLastActive(s.daysInactive);
  if (s.classes.length > 1) {
    return `${s.classes.map((c) => c.className).join(' · ')} · ${last}`;
  }
  const [only] = s.classes;
  const topic = only.weakestTopic ? ` · weakest: ${only.weakestTopic}` : '';
  return `${only.className}${topic} · ${last}`;
};

export const AtRiskStudentRow = ({
  student,
  onRemind,
}: {
  student: AtRiskStudent;
  onRemind: (student: AtRiskStudent) => void;
}) => (
  <li className="flex items-center gap-3 border-b py-3 last:border-b-0">
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-sm font-semibold text-destructive"
    >
      {initials(student.fullName)}
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{student.fullName}</span>
        {student.classes.length > 1 && (
          <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
            At risk in {student.classes.length} classes
          </span>
        )}
      </div>
      <p className="m-0 truncate text-sm text-muted-foreground">
        {describe(student)}
      </p>
    </div>
    <span className="text-lg font-bold text-destructive">
      {formatPercent(student.mastery)}
    </span>
    <Button variant="outline" onClick={() => onRemind(student)}>
      Remind
    </Button>
  </li>
);