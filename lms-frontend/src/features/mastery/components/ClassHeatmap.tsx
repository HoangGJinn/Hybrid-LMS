import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@shared/utils/cn';
import type { ClassMastery } from '../types/mastery.types';
import {
  masteryLevel,
  summarizeClass,
  toPercent,
  type ClassSummary,
} from '../utils/mastery-level';

type SortKey = 'name' | 'average';

/** Opacity inside a level band so 41% and 69% do not look identical. */
const cellOpacity = (p: number): number => 0.55 + 0.45 * Math.min(1, Math.max(0, p));

export const Legend = () => (
  <ul className="m-0 flex list-none flex-wrap items-center gap-4 p-0 text-xs text-muted-foreground">
    {[
      { label: 'Mastered (70%+)', p: 0.9 },
      { label: 'Developing (40–69%)', p: 0.55 },
      { label: 'Needs review (<40%)', p: 0.2 },
    ].map(({ label, p }) => (
      <li key={label} className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded" style={{ background: masteryLevel(p).color }} />
        {label}
      </li>
    ))}
    <li className="flex items-center gap-1.5">
      <span className="h-3 w-3 rounded border border-dashed" />
      Not practised
    </li>
  </ul>
);

/** Students (rows) × topics (columns); each cell is that student's mastery of the topic. */
export const ClassHeatmap = ({
  data,
  summary,
}: {
  data: ClassMastery;
  summary?: ClassSummary;
}) => {
  const computed = useMemo(() => summary ?? summarizeClass(data), [summary, data]);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'average',
    dir: 'asc',
  });

  const rows = useMemo(() => {
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...computed.rows].sort((a, b) => {
      if (sort.key === 'name') {
        return factor * a.student.fullName.localeCompare(b.student.fullName);
      }
      // Students who have not practised anything sit at the "lowest" end.
      return factor * ((a.average ?? -1) - (b.average ?? -1));
    });
  }, [computed.rows, sort]);

  const toggle = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const SortIcon = sort.dir === 'asc' ? ArrowUp : ArrowDown;

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-muted/50 text-xs text-muted-foreground">
            <th className="sticky left-0 z-10 min-w-[200px] bg-muted px-3 py-2 text-left font-medium">
              <button type="button" onClick={() => toggle('name')} className="inline-flex items-center gap-1 font-medium">
                Student {sort.key === 'name' && <SortIcon className="h-3 w-3" />}
              </button>
            </th>
            {data.topics.map((t) => (
              <th key={t.kcId} className="min-w-[88px] max-w-[120px] px-2 py-2 text-center font-medium">
                <span className="line-clamp-2" title={t.name}>
                  {t.name}
                </span>
              </th>
            ))}
            <th className="min-w-[88px] px-2 py-2 text-center font-medium">
              <button type="button" onClick={() => toggle('average')} className="inline-flex items-center gap-1 font-medium">
                Average {sort.key === 'average' && <SortIcon className="h-3 w-3" />}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ student, byTopic, average }) => (
            <tr key={student.id} className="border-t">
              <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-1.5 text-left font-normal">
                <span className="block font-medium">{student.fullName}</span>
                <span className="block text-xs text-muted-foreground">{student.studentCode}</span>
              </th>
              {data.topics.map((t) => {
                const p = byTopic.get(t.kcId);
                return (
                  <td key={t.kcId} className="p-1 text-center">
                    {p === undefined ? (
                      <div
                        className="mx-auto flex h-9 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground"
                        title="Not practised"
                      >
                        —
                      </div>
                    ) : (
                      <div
                        className="mx-auto flex h-9 items-center justify-center rounded-md text-xs font-semibold tabular-nums text-white"
                        style={{ background: masteryLevel(p).color, opacity: cellOpacity(p) }}
                        title={`${student.fullName} · ${t.name}: ${toPercent(p)}% (${masteryLevel(p).label})`}
                      >
                        {toPercent(p)}%
                      </div>
                    )}
                  </td>
                );
              })}
              <td className="px-2 py-1.5 text-center">
                {average === null ? (
                  <span className="text-xs text-muted-foreground">—</span>
                ) : (
                  <span
                    className={cn('text-sm font-semibold tabular-nums')}
                    style={{ color: masteryLevel(average).color }}
                  >
                    {toPercent(average)}%
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t bg-muted/40 text-xs">
            <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-medium">
              Class average
            </th>
            {computed.distribution.map((d) => (
              <td key={d.topic.kcId} className="px-2 py-2 text-center font-semibold tabular-nums">
                {d.average === null ? '—' : `${toPercent(d.average)}%`}
              </td>
            ))}
            <td className="px-2 py-2 text-center font-semibold tabular-nums">
              {computed.classAverage === null ? '—' : `${toPercent(computed.classAverage)}%`}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};