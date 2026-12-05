import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@shared/utils/cn';
import { formatDelta, type DeltaTone } from '../utils/analytics-format';

const toneClass: Record<DeltaTone, string> = {
  up: 'text-emerald-700',
  down: 'text-destructive',
  flat: 'text-muted-foreground',
};

const Icon = { up: TrendingUp, down: TrendingDown, flat: Minus } as const;

/** "+4 pts" / "-5 pts" against 7 days ago. Renders nothing when there is no history to compare with. */
export const DeltaBadge = ({ delta }: { delta: number | null }) => {
  const view = formatDelta(delta);
  if (!view) return null;
  const TrendIcon = Icon[view.tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-sm font-medium',
        toneClass[view.tone],
      )}
      title="Change in average mastery over the last 7 days"
    >
      <TrendIcon className="h-4 w-4" aria-hidden="true" />
      {view.label}
    </span>
  );
};