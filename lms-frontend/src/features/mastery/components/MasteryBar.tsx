import { cn } from '@shared/utils/cn';
import {
  STRONG_FROM,
  WEAK_BELOW,
  masteryLevel,
  toPercent,
} from '../utils/mastery-level';

/** Mastery meter with faint ticks on the 40% and 70% level boundaries. */
export const MasteryBar = ({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) => (
  <div
    role="meter"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={toPercent(value)}
    className={cn('relative h-2.5 w-full overflow-hidden rounded-full bg-muted', className)}
  >
    <div
      className="h-full rounded-full transition-all"
      style={{
        width: `${Math.max(2, Math.min(100, value * 100))}%`,
        background: masteryLevel(value).color,
      }}
    />
    {[WEAK_BELOW, STRONG_FROM].map((tick) => (
      <span
        key={tick}
        aria-hidden="true"
        className="absolute top-0 h-full w-px bg-background/80"
        style={{ left: `${tick * 100}%` }}
      />
    ))}
  </div>
);

/** Small coloured pill with the level name. */
export const LevelPill = ({ value }: { value: number }) => {
  const level = masteryLevel(value);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ background: level.soft, color: level.color }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: level.color }}
      />
      {level.label}
    </span>
  );
};