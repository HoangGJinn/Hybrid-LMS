/** Hạn mức theo ngày (RPD) của Gemini reset lúc nửa đêm giờ Pacific. */
const TZ = 'America/Los_Angeles';
export const QUOTA_TZ = TZ;

export const ptDate = (ms: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ms));

export const msUntilPtMidnight = (ms: number): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return ((24 - get('hour')) * 3600 - get('minute') * 60 - get('second')) * 1000;
};

/** "3 giờ 20 phút" / "45 phút" – dùng trong thông báo hết hạn mức. */
export const formatWait = (ms: number): string => {
  const totalMin = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
};