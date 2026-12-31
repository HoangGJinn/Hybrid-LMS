import { Check, Clock, Play, RotateCcw, SkipForward } from 'lucide-react';
import { toPercent } from '@features/mastery';
import { Button } from '@shared/components/ui/button';
import { cn } from '@shared/utils/cn';
import type { RoadmapItem, RoadmapItemStatus } from '../types/roadmap.types';
import { ACTION_LABEL, STATUS_LABEL, formatDueDate, formatMinutes } from '../utils/roadmap-view';

const STATUS_TONE: Record<RoadmapItemStatus, string> = {
  PENDING: 'bg-muted text-muted-foreground',
  IN_PROGRESS: 'bg-primary/25 text-brand',
  COMPLETED: 'bg-success/15 text-success',
  SKIPPED: 'bg-muted text-muted-foreground line-through',
};

const MasteryShift = ({ before, now }: { before: number | null; now: number | null }) => {
  if (now === null) return <span>Not practised yet</span>;
  if (before === null || Math.abs(now - before) < 0.005) return <span>Mastery {toPercent(now)}%</span>;
  const up = now > before;
  return (
    <span>
      Mastery {toPercent(before)}% {'-> '}
      <span className={up ? 'font-medium text-success' : 'font-medium text-destructive'}>{toPercent(now)}%</span>
    </span>
  );
};

export const RoadmapItemCard = ({
  item,
  disabled,
  onStatusChange,
}: {
  item: RoadmapItem;
  disabled: boolean;
  onStatusChange: (itemId: string, status: RoadmapItemStatus) => void;
}) => {
  const closed = item.status === 'COMPLETED' || item.status === 'SKIPPED';
  const set = (status: RoadmapItemStatus) => onStatusChange(item.id, status);
  return (
    <div className={cn('rounded-lg border bg-background p-4', closed && 'opacity-70')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{item.kcName}</span>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          {ACTION_LABEL[item.action]}
        </span>
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_TONE[item.status])}>
          {STATUS_LABEL[item.status]}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">Priority {Math.round(item.priorityScore)}</span>
      </div>

      {item.reason && <p className="m-0 mt-2 text-sm">{item.reason}</p>}

      {item.activities.length > 0 && (
        <ul className="m-0 mt-2 list-disc pl-5 text-sm text-muted-foreground">
          {item.activities.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <MasteryShift before={item.masteryAtGeneration} now={item.currentMastery} />
        {item.dueDate && <span>Due {formatDueDate(item.dueDate)}</span>}
        {item.estMinutes !== null && (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatMinutes(item.estMinutes)}
          </span>
        )}
        {item.targetDifficulty !== null && <span>Difficulty {item.targetDifficulty}/5</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {item.status === 'PENDING' && (
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => set('IN_PROGRESS')}>
            <Play /> Start
          </Button>
        )}
        {(item.status === 'PENDING' || item.status === 'IN_PROGRESS') && (
          <>
            <Button size="sm" disabled={disabled} onClick={() => set('COMPLETED')}>
              <Check /> Mark done
            </Button>
            <Button size="sm" variant="ghost" disabled={disabled} onClick={() => set('SKIPPED')}>
              <SkipForward /> Skip
            </Button>
          </>
        )}
        {closed && (
          <Button size="sm" variant="ghost" disabled={disabled} onClick={() => set('PENDING')}>
            <RotateCcw /> Reopen
          </Button>
        )}
      </div>
    </div>
  );
};
