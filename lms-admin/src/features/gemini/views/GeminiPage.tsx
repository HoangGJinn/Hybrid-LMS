import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Play, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/Button';
import { LoadingState } from '@/shared/components/LoadingState';
import { ErrorState } from '@/shared/components/ErrorState';
import { cn } from '@/shared/utils/cn';
import { geminiService } from '../api/gemini.service';
import { useGeminiStats } from '../hooks/useGeminiStats';
import type { GeminiKind } from '../types/gemini.types';

const nf = new Intl.NumberFormat('vi-VN');
const KINDS: GeminiKind[] = ['question', 'roadmap', 'feedback'];

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'warn' | 'bad' }) {
  return (
    <div className="rounded-lg border p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('mt-1 text-2xl font-semibold', tone === 'warn' && 'text-warning', tone === 'bad' && 'text-destructive')}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

const pctTone = (p: number | null) => (p === null ? undefined : p >= 90 ? 'bad' : p >= 70 ? 'warn' : undefined);

export default function GeminiPage() {
  const [days, setDays] = useState(7);
  const [live, setLive] = useState(true);
  const { data, isLoading, error, refetch, isFetching } = useGeminiStats(days, live ? 5000 : false);
  const [output, setOutput] = useState('');
  const test = useMutation({
    mutationFn: (k: GeminiKind) => geminiService.runTest(k),
    onSuccess: (r) => {
      setOutput(JSON.stringify(r, null, 2));
      toast.success(`Gemini OK (${r.kind}) – ${r.elapsedMs}ms`);
      void refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={error.message} onRetry={() => void refetch()} />;
  if (!data?.enabled || !data.today || !data.limits || !data.realtime || !data.latency || !data.queue)
    return (
      <div className="rounded-lg border p-6 text-sm">
        Tích hợp Gemini đang tắt. Đặt <code>GEMINI_API_KEY</code>, <code>GEMINI_MODEL</code>, <code>GEMINI_RPM</code> và{' '}
        <code>REDIS_URL</code> trong <code>.env</code> của backend rồi khởi động lại.
      </div>
    );

  const { today, limits, realtime, latency, queue, daily = [], byKind = [], recent = [] } = data;
  const maxTokens = Math.max(1, ...daily.map((d) => d.totalTokens));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Gemini</h1>
          <p className="text-sm text-muted-foreground">
            Model <b>{data.model}</b> · bậc <b>{data.tier}</b> · RPD reset: {data.quotaDayTimezone}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select className="rounded-md border bg-background px-2 py-1.5 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 14, 30].map((d) => <option key={d} value={d}>{d} ngày</option>)}
          </select>
          <Button variant="outline" onClick={() => setLive((v) => !v)}>{live ? 'Live 5s' : 'Đã dừng'}</Button>
          <Button variant="outline" onClick={() => void refetch()} isLoading={isFetching}><RefreshCw className="size-4" /></Button>
        </div>
      </div>

      {data.tier === 'free' && (
        <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
          Bậc miễn phí: Google có thể dùng prompt/response để cải tiến sản phẩm (có thể có người đọc). Chỉ gửi nội dung tổng hợp,
          không gửi dữ liệu thật của sinh viên.
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Request hôm nay" value={nf.format(today.requests)}
          hint={limits.rpd ? `${today.rpdUsedPct}% của RPD ${nf.format(limits.rpd)}` : 'Chưa đặt GEMINI_RPD'} tone={pctTone(today.rpdUsedPct)} />
        <Stat label="Token hôm nay" value={nf.format(today.totalTokens)}
          hint={`vào ${nf.format(today.promptTokens)} · ra ${nf.format(today.outputTokens)} · suy luận ${nf.format(today.thoughtsTokens)}`} />
        <Stat label="RPM (60s qua)" value={`${realtime.rpmLast60s} / ${limits.effectiveRpm}`}
          hint={`hạn mức project ${limits.rpm}`} tone={realtime.rpmLast60s >= limits.effectiveRpm ? 'warn' : undefined} />
        <Stat label="TPM (60s qua)" value={nf.format(realtime.tpmLast60s)}
          hint={limits.tpm ? `hạn mức ${nf.format(limits.tpm)}` : 'Chưa đặt GEMINI_TPM'}
          tone={limits.tpm && realtime.tpmLast60s >= limits.tpm * 0.9 ? 'bad' : undefined} />
        <Stat label="Lỗi / 429 / JSON sai" value={`${today.errors} / ${today.rateLimited} / ${today.invalid}`} tone={today.rateLimited ? 'warn' : undefined} />
        <Stat label="Độ trễ TB / p95" value={`${nf.format(latency.avgMs)} / ${nf.format(latency.p95Ms)} ms`} hint={`${latency.samples} mẫu gần nhất`} />
        <Stat label="Hàng đợi" value={`${queue.waiting} chờ · ${queue.active} chạy`} hint={`${queue.delayed} bị hoãn · ${queue.failed} lỗi`} />
        <Stat label="Job hoàn thành (1h)" value={nf.format(queue.completed)} />
      </section>

      <section className="rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-medium">Token theo ngày (giờ Pacific)</h2>
        <div className="space-y-1.5">
          {daily.map((d) => (
            <div key={d.date} className="flex items-center gap-3 text-xs">
              <span className="w-20 shrink-0 text-muted-foreground">{d.date.slice(5)}</span>
              <div className="h-4 flex-1 rounded bg-muted">
                <div className="h-4 rounded bg-primary" style={{ width: `${(d.totalTokens / maxTokens) * 100}%` }} />
              </div>
              <span className="w-40 shrink-0 text-right">{nf.format(d.totalTokens)} tok · {d.requests} req</span>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 text-sm font-medium">Theo giai đoạn (hôm nay)</h2>
          {byKind.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có dữ liệu</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th>Kind</th><th className="text-right">Request</th><th className="text-right">Token</th></tr></thead>
              <tbody>{byKind.map((k) => (
                <tr key={k.kind}><td>{k.kind}</td><td className="text-right">{k.requests}</td><td className="text-right">{nf.format(k.tokens)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 text-sm font-medium">Chạy thử (prompt giả lập, qua hàng đợi)</h2>
          <div className="flex gap-2">
            {KINDS.map((k) => (
              <Button key={k} variant="outline" disabled={test.isPending} isLoading={test.isPending && test.variables === k} onClick={() => test.mutate(k)}>
                <Play className="mr-1 size-3.5" />{k}
              </Button>
            ))}
          </div>
          {output && <pre className="mt-3 max-h-64 overflow-auto rounded bg-muted p-3 text-xs">{output}</pre>}
        </div>
      </section>

      <section className="rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-medium">20 lần gọi gần nhất</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-muted-foreground"><th>Giờ</th><th>Kind</th><th>Status</th><th className="text-right">Độ trễ</th><th className="text-right">Token vào/ra/suy luận</th><th>Lỗi</th></tr></thead>
            <tbody>{recent.map((r, i) => (
              <tr key={`${r.ts}-${i}`} className="border-t">
                <td>{new Date(r.ts).toLocaleTimeString('vi-VN')}</td><td>{r.kind}</td>
                <td className={cn(!r.ok && 'text-destructive')}>{r.status || 'net'}</td>
                <td className="text-right">{nf.format(r.latencyMs)} ms</td>
                <td className="text-right">{r.promptTokens}/{r.outputTokens}/{r.thoughtsTokens}</td>
                <td className="max-w-xs truncate">{r.error}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
