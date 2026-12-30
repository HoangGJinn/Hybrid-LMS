import { useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart as RechartsRadar,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { STRONG_FROM, toPercent } from '../utils/mastery-level';
import type { RadarPoint } from '../utils/radar';

/** Below this chart width the axes show numbers and the names are listed under the chart. */
const COMPACT_BELOW = 480;
const MAX_LABEL_LENGTH = 24;
const shorten = (label: string): string =>
  label.length > MAX_LABEL_LENGTH ? `${label.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…` : label;

const TARGET_COLOR = 'hsl(var(--success))';
const VALUE_COLOR = 'hsl(var(--brand))';
const LOW_DATA_COLOR = 'hsl(var(--warning))';

const Dot = ({ cx, cy, payload }: { cx?: number; cy?: number; payload?: RadarPoint }) => (
  <circle
    cx={cx}
    cy={cy}
    r={payload?.lowData ? 4.5 : 3}
    strokeWidth={2}
    stroke={payload?.lowData ? LOW_DATA_COLOR : VALUE_COLOR}
    fill={payload?.lowData ? 'hsl(var(--card))' : VALUE_COLOR}
  />
);

const PointTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: readonly { payload: RadarPoint }[];
}) => {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="max-w-[220px] rounded-lg border bg-card px-3 py-2 text-xs shadow-sm">
      <p className="m-0 font-semibold">{point.name}</p>
      <p className="m-0 mt-1">{point.value}% mastery</p>
      <p className="m-0 text-muted-foreground">
        {point.attempts} {point.attempts === 1 ? 'answer' : 'answers'}
        {point.lowData && ' · estimate not reliable yet'}
      </p>
    </div>
  );
};

/** Knowledge mastery radar of one course against the "Mastered" threshold. */
const RadarChart = ({ points }: { points: RadarPoint[] }) => {
  const [compact, setCompact] = useState(false);
  const target = toPercent(STRONG_FROM);
  const rows = points.map((p) => ({ ...p, target }));
  return (
    <div>
      <div
        role="img"
        aria-label="Knowledge mastery radar chart"
        className="[&_*]:outline-none"
        style={{ width: '100%', height: compact ? 300 : 380 }}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          onResize={(width) => setCompact(width < COMPACT_BELOW)}
        >
          <RechartsRadar data={rows} outerRadius="76%">
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis
              dataKey={compact ? 'index' : 'name'}
              tickFormatter={(label: string | number) => shorten(String(label))}
              tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
            />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              dataKey="target"
              stroke={TARGET_COLOR}
              strokeDasharray="5 4"
              strokeWidth={1.5}
              fill="none"
              activeDot={false}
              isAnimationActive={false}
            />
            <Radar
              dataKey="value"
              stroke={VALUE_COLOR}
              fill="hsl(var(--primary))"
              fillOpacity={0.3}
              strokeWidth={2}
              dot={<Dot />}
              isAnimationActive={false}
            />
            <Tooltip content={<PointTooltip />} />
          </RechartsRadar>
        </ResponsiveContainer>
      </div>
      <ul className="m-0 mt-2 flex list-none flex-wrap justify-center gap-4 p-0 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2" style={{ borderColor: VALUE_COLOR }} />
          <span>Your mastery</span>
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: TARGET_COLOR }} />
          <span>Mastered target ({target}%)</span>
        </li>
        {points.some((p) => p.lowData) && (
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: LOW_DATA_COLOR }} />
            <span>Too few answers</span>
          </li>
        )}
      </ul>
      {compact && (
        <ol className="m-0 mt-3 list-none space-y-1 border-t p-0 pt-3 text-xs">
          {points.map((p) => (
            <li key={p.index} className="flex justify-between gap-3">
              <span>
                {p.index}. {p.name}
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{p.value}%</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export default RadarChart;