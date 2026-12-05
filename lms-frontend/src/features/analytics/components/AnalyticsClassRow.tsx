import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Bar } from '@shared/components/Bar';
import { cn } from '@shared/utils/cn';
import { masteryTone } from '@shared/utils/mastery-tone';
import type { AnalyticsClassSummary } from '../types/analytics.types';
import { analyticsPath, formatPercent } from '../utils/analytics-format';
import { DeltaBadge } from './DeltaBadge';

/** One class of the overview. The whole row links to the class detail page. */
export const AnalyticsClassRow = ({
  item,
}: {
  item: AnalyticsClassSummary;
}) => (
  <li className="border-b last:border-b-0">
    <Link
      to={analyticsPath(item.classId)}
      className="block rounded-md px-1 py-4 text-inherit no-underline hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{item.className}</span>
        <span className="text-sm text-muted-foreground">
          {item.subjectCode}
        </span>
        {item.atRiskCount > 0 && (
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-medium',
              item.needsAttention
                ? 'bg-destructive/10 text-destructive'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {item.atRiskCount} at risk
          </span>
        )}
        <span className="ml-auto text-lg font-bold">
          {formatPercent(item.avgMastery)}
        </span>
        <ChevronRight
          className="h-5 w-5 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
      <div className="mt-2 pr-8">
        <Bar
          value={(item.avgMastery ?? 0) * 100}
          className={
            item.avgMastery === null
              ? 'bg-muted-foreground/30'
              : masteryTone(item.avgMastery)
          }
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <span>{item.studentCount} students</span>
        {item.weakestTopic && <span>Weakest: {item.weakestTopic}</span>}
        <DeltaBadge delta={item.delta} />
      </div>
    </Link>
  </li>
);