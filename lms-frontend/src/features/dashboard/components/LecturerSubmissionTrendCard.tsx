import { useEffect, useRef, useState } from 'react';
import { cn } from '@shared/utils/cn';
import type {
  LecturerSubmissionTrendPoint,
  LecturerTrendDateRange,
} from '../types/lecturer-dashboard.types';
import {
  clampTrendRange,
  formatDisplayDate,
  formatShortDate,
  niceChartMax,
  parseDateKeyParts,
} from '../utils/lecturer-dashboard.utils';

const DATE_INPUT_CLASS =
  'h-7 rounded-[4px] border border-input bg-background px-2 text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const DEFAULT_W = 640;
const H = 180;
const PAD = { top: 10, right: 16, bottom: 22, left: 28 };

export const LecturerSubmissionTrendCard = ({
  points,
  range,
  onRangeChange,
  isFetching = false,
}: {
  points: LecturerSubmissionTrendPoint[];
  range: LecturerTrendDateRange;
  onRangeChange: (range: LecturerTrendDateRange) => void;
  isFetching?: boolean;
}) => {
  const [hover, setHover] = useState<number | null>(null);
  const [draftFrom, setDraftFrom] = useState<string | null>(null);
  const [draftTo, setDraftTo] = useState<string | null>(null);
  const [width, setWidth] = useState(DEFAULT_W);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(Math.max(240, next));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hasData = points.some((p) => p.submitted > 0 || p.graded > 0);
  const totalSubmitted = points.reduce((sum, p) => sum + p.submitted, 0);
  const totalGraded = points.reduce((sum, p) => sum + p.graded, 0);
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const max = niceChartMax(
    Math.max(1, ...points.map((p) => Math.max(p.submitted, p.graded))),
  );
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;
  const x = (i: number) =>
    points.length === 1 ? PAD.left + innerW / 2 : PAD.left + i * step;
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

  const line = (key: 'submitted' | 'graded') =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p[key])}`).join(' ');
  const area =
    points.length > 1
      ? `${line('submitted')} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
      : '';

  const safeHover = hover !== null && hover < points.length ? hover : null;
  const active = safeHover ?? Math.max(0, points.length - 1);
  const current = points[active];
  const maxLabels = Math.max(2, Math.floor(innerW / 56));
  const labelEvery =
    points.length > 1
      ? Math.max(1, Math.ceil((points.length - 1) / Math.max(1, maxLabels - 1)))
      : 1;
  const minEndGap = Math.ceil(labelEvery * 0.6);
  const spansMultipleYears = range.from.slice(0, 4) !== range.to.slice(0, 4);
  const ticks = [0, max / 2, max];

  const handleFromChange = (value: string) => {
    if (parseDateKeyParts(value)) {
      setDraftFrom(null);
      setDraftTo(null);
      onRangeChange(clampTrendRange({ from: value, to: range.to }, 'from'));
      return;
    }
    setDraftFrom(value);
  };

  const handleToChange = (value: string) => {
    if (parseDateKeyParts(value)) {
      setDraftFrom(null);
      setDraftTo(null);
      onRangeChange(clampTrendRange({ from: range.from, to: value }, 'to'));
      return;
    }
    setDraftTo(value);
  };

  return (
    <section className="flex h-full min-w-0 flex-col rounded-[5px] border bg-card">
      <header className="flex min-h-[45px] flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="m-0 text-sm font-semibold">Submissions vs graded</h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {totalSubmitted} submitted, {totalGraded} graded
          </span>
        </div>
        <div
          role="group"
          aria-label="Submission trend date range"
          className="inline-flex flex-wrap items-center gap-1.5"
        >
          <input
            type="date"
            aria-label="From date"
            value={draftFrom ?? range.from}
            onChange={(e) => handleFromChange(e.target.value)}
            onBlur={() => setDraftFrom(null)}
            className={DATE_INPUT_CLASS}
          />
          <span aria-hidden="true" className="text-xs text-muted-foreground">
            –
          </span>
          <input
            type="date"
            aria-label="To date"
            value={draftTo ?? range.to}
            onChange={(e) => handleToChange(e.target.value)}
            onBlur={() => setDraftTo(null)}
            className={DATE_INPUT_CLASS}
          />
        </div>
      </header>
      <div
        className={cn(
          'flex flex-1 flex-col p-4 transition-opacity',
          isFetching && 'opacity-60',
        )}
        ref={containerRef}
      >
        {!hasData ? (
          <p className="m-auto py-8 text-center text-[13px] text-muted-foreground">
            {range.from === range.to
              ? `0 submissions or grading events on ${formatDisplayDate(range.from)}.`
              : `0 submissions or grading events from ${formatDisplayDate(range.from)} to ${formatDisplayDate(range.to)}.`}
          </p>
        ) : (
          <>
            <p className="m-0 mb-2 min-h-5 text-xs tabular-nums text-muted-foreground">
              {current && (
                <>
                  <span className="font-medium text-foreground">
                    {spansMultipleYears
                      ? formatDisplayDate(current.date)
                      : formatShortDate(current.date)}
                  </span>
                  {', '}
                  {current.submitted} submitted, {current.graded} graded
                </>
              )}
            </p>
            <svg
              viewBox={`0 0 ${width} ${H}`}
              className="block h-[180px] w-full"
              role="img"
              aria-label="Daily student submissions and graded items"
              onMouseLeave={() => setHover(null)}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke="hsl(var(--border))"
                    strokeDasharray={t === 0 ? undefined : '2 4'}
                  />
                  <text
                    x={PAD.left - 6}
                    y={y(t) + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="hsl(var(--muted-foreground))"
                  >
                    {Math.round(t)}
                  </text>
                </g>
              ))}
              {points.length === 1 && current ? (
                <>
                  <circle
                    data-testid="trend-single-graded-point"
                    cx={x(0)}
                    cy={y(current.graded)}
                    r="3.5"
                    fill="hsl(var(--card))"
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth="1.5"
                  />
                  <circle
                    data-testid="trend-single-submitted-point"
                    cx={x(0)}
                    cy={y(current.submitted)}
                    r="4"
                    fill="hsl(var(--brand))"
                  />
                </>
              ) : (
                <>
                  {area && <path d={area} fill="hsl(var(--brand))" opacity="0.1" />}
                  <path
                    d={line('graded')}
                    fill="none"
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={line('submitted')}
                    fill="none"
                    stroke="hsl(var(--brand))"
                    strokeWidth="2"
                  />
                </>
              )}
              {safeHover !== null && current && (
                <>
                  <line
                    x1={x(safeHover)}
                    x2={x(safeHover)}
                    y1={PAD.top}
                    y2={y(0)}
                    stroke="hsl(var(--foreground))"
                    strokeOpacity="0.25"
                  />
                  <circle
                    cx={x(safeHover)}
                    cy={y(current.graded)}
                    r="3"
                    fill="hsl(var(--card))"
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={x(safeHover)}
                    cy={y(current.submitted)}
                    r="3.5"
                    fill="hsl(var(--brand))"
                  />
                </>
              )}
              {points.map((p, i) => {
                const isFirst = i === 0;
                const isLast = i === points.length - 1;
                const showLabel =
                  isFirst ||
                  isLast ||
                  (i % labelEvery === 0 && points.length - 1 - i >= minEndGap);
                if (!showLabel) return null;
                let textAnchor: 'start' | 'middle' | 'end' = 'middle';
                if (points.length > 1) {
                  if (isFirst) textAnchor = 'start';
                  else if (isLast) textAnchor = 'end';
                }
                return (
                  <text
                    key={p.date}
                    x={x(i)}
                    y={H - 6}
                    textAnchor={textAnchor}
                    fontSize="10"
                    fill="hsl(var(--muted-foreground))"
                  >
                    {formatShortDate(p.date)}
                  </text>
                );
              })}
              {points.map((p, i) => {
                const left =
                  points.length === 1
                    ? PAD.left
                    : Math.max(PAD.left, x(i) - step / 2);
                const right =
                  points.length === 1
                    ? width - PAD.right
                    : Math.min(width - PAD.right, x(i) + step / 2);
                return (
                  <rect
                    key={`hit-${p.date}`}
                    x={left}
                    y={PAD.top}
                    width={Math.max(right - left, 4)}
                    height={innerH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHover(i)}
                  />
                );
              })}
            </svg>
            <ul className="m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground">
              <li className="flex list-none items-center gap-1.5">
                <span className="h-0.5 w-4 bg-brand" /> Submitted
              </li>
              <li className="flex list-none items-center gap-1.5">
                <span className="h-0 w-4 border-t border-dashed border-muted-foreground" />
                Graded
              </li>
            </ul>
          </>
        )}
      </div>
    </section>
  );
};
