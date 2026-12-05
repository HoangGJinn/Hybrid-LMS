import { CheckCircle2, Circle, CircleDot, MinusCircle } from 'lucide-react';
import { cn } from '@shared/utils/cn';
import type { RoadmapItem, RoadmapItemStatus } from '../types/roadmap.types';
import { groupByMilestone } from '../utils/roadmap-view';
import { RoadmapItemCard } from './RoadmapItemCard';

const MARKER: Record<RoadmapItemStatus, { Icon: typeof Circle; cls: string }> = {
  COMPLETED: { Icon: CheckCircle2, cls: 'text-success' },
  IN_PROGRESS: { Icon: CircleDot, cls: 'text-brand' },
  PENDING: { Icon: Circle, cls: 'text-muted-foreground' },
  SKIPPED: { Icon: MinusCircle, cls: 'text-muted-foreground' },
};

/** The steps of a roadmap, grouped by phase and laid out along a vertical line. */
export const RoadmapTimeline = ({
  items,
  disabled,
  onStatusChange,
}: {
  items: readonly RoadmapItem[];
  disabled: boolean;
  onStatusChange: (itemId: string, status: RoadmapItemStatus) => void;
}) => (
  <div className="space-y-6">
    {groupByMilestone(items).map((group) => (
      <section key={group.name}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 text-base font-semibold">{group.name}</h3>
          <span className="text-xs text-muted-foreground">
            {group.done}/{group.items.length} done
          </span>
        </div>
        <ol className="m-0 list-none border-l-2 border-border p-0 pl-6">
          {group.items.map((item) => {
            const { Icon, cls } = MARKER[item.status];
            return (
              <li key={item.id} className="relative pb-4 last:pb-0">
                <span className="absolute -left-[35px] top-4 rounded-full bg-background">
                  <Icon className={cn('h-5 w-5', cls)} />
                </span>
                <RoadmapItemCard item={item} disabled={disabled} onStatusChange={onStatusChange} />
              </li>
            );
          })}
        </ol>
      </section>
    ))}
  </div>
);
