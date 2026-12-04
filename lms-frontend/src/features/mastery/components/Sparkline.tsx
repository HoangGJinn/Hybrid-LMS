import { masteryLevel } from '../utils/mastery-level';

/** Tiny trend line of p_know over the latest answers; the colour follows the latest level. */
export const Sparkline = ({
  points,
  width = 96,
  height = 28,
}: {
  points: readonly number[];
  width?: number;
  height?: number;
}) => {
  if (points.length < 2) {
    return (
      <span className="text-xs text-muted-foreground" style={{ width }}>
        Not enough data
      </span>
    );
  }
  const pad = 3;
  const x = (i: number) => pad + (i / (points.length - 1)) * (width - pad * 2);
  const y = (p: number) => pad + (1 - p) * (height - pad * 2);
  const last = points[points.length - 1];
  const color = masteryLevel(last).color;
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p).toFixed(1)}`)
    .join(' ');
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Trend over the last ${points.length} answers`}
    >
      <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(points.length - 1)} cy={y(last)} r={2.8} fill={color} />
    </svg>
  );
};