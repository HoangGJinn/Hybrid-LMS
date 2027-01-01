import type { KcHistoryEntry } from '../types/mastery.types';
import {
  LEVEL_LIST,
  STRONG_FROM,
  WEAK_BELOW,
  toPercent,
} from '../utils/mastery-level';

const W = 640;
const H = 230;
const LEFT = 40;
const RIGHT = 16;
const TOP = 12;
const BOTTOM = 34;

/**
 * How mastery of one topic moved answer by answer: the line is p_know, shaded bands are the three levels,
 * and each dot is one answer (green = correct, red = wrong).
 */
export const MasteryTimeline = ({
  entries,
}: {
  entries: readonly KcHistoryEntry[];
}) => {
  if (entries.length === 0) return null;
  // Point 0 is the starting mastery before the first answer in the window.
  const values = [entries[0].pBefore, ...entries.map((e) => e.pAfter)];
  const innerW = W - LEFT - RIGHT;
  const innerH = H - TOP - BOTTOM;
  const x = (i: number) => LEFT + (i / (values.length - 1)) * innerW;
  const y = (p: number) => TOP + (1 - p) * innerH;
  const line = values
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p).toFixed(1)}`)
    .join(' ');
  const bands = [
    { from: STRONG_FROM, to: 1, level: LEVEL_LIST[0] },
    { from: WEAK_BELOW, to: STRONG_FROM, level: LEVEL_LIST[1] },
    { from: 0, to: WEAK_BELOW, level: LEVEL_LIST[2] },
  ];
  const labelEvery = Math.max(1, Math.ceil(entries.length / 10));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Mastery after each of the last ${entries.length} answers`}
    >
      {bands.map(({ from, to, level }) => (
        <rect
          key={level.key}
          x={LEFT}
          y={y(to)}
          width={innerW}
          height={y(from) - y(to)}
          fill={level.soft}
        />
      ))}
      {[0, WEAK_BELOW, STRONG_FROM, 1].map((tick) => (
        <g key={tick}>
          <line
            x1={LEFT}
            x2={W - RIGHT}
            y1={y(tick)}
            y2={y(tick)}
            stroke="hsl(var(--border))"
            strokeDasharray={tick === WEAK_BELOW || tick === STRONG_FROM ? '4 3' : undefined}
          />
          <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="hsl(var(--muted-foreground))">
            {toPercent(tick)}%
          </text>
        </g>
      ))}
      <path d={line} fill="none" stroke="hsl(var(--foreground))" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(0)} cy={y(values[0])} r={3.5} fill="hsl(var(--card))" stroke="hsl(var(--foreground))" strokeWidth={2}>
        <title>{`Start: ${toPercent(values[0])}%`}</title>
      </circle>
      {entries.map((e, i) => (
        <g key={e.answerId}>
          <circle
            cx={x(i + 1)}
            cy={y(e.pAfter)}
            r={5}
            fill={e.isCorrect ? 'hsl(var(--success))' : 'hsl(var(--destructive))'}
            stroke="hsl(var(--card))"
            strokeWidth={2}
          >
            <title>{`Answer ${i + 1}: ${e.isCorrect ? 'correct' : 'wrong'}, ${toPercent(e.pBefore)}% -> ${toPercent(e.pAfter)}%`}</title>
          </circle>
          {(i % labelEvery === 0 || i === entries.length - 1) && (
            <text x={x(i + 1)} y={H - 12} textAnchor="middle" fontSize={11} fill="hsl(var(--muted-foreground))">
              {i + 1}
            </text>
          )}
        </g>
      ))}
      <text x={LEFT + innerW / 2} y={H - 1} textAnchor="middle" fontSize={11} fill="hsl(var(--muted-foreground))">
        Answer number
      </text>
    </svg>
  );
};