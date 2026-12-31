export interface GeminiUsage {
  promptTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
}

export interface GeminiCallEvent extends GeminiUsage {
  ts: number;
  kind: string;
  model: string;
  status: number;
  latencyMs: number;
  ok: boolean;
  error?: string;
}

export interface GeminiStatsDay {
  date: string;
  requests: number;
  success: number;
  errors: number;
  rateLimited: number;
  invalid: number;
  promptTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  avgLatencyMs: number;
}

export interface GeminiStatsResponse {
  enabled: boolean;
  model?: string;
  tier?: 'free' | 'paid';
  limits?: { rpm: number; effectiveRpm: number; tpm: number | null; rpd: number | null };
  realtime?: { rpmLast60s: number; tpmLast60s: number };
  today?: GeminiStatsDay & { rpdUsedPct: number | null };
  daily?: GeminiStatsDay[];
  byKind?: { kind: string; requests: number; tokens: number }[];
  latency?: { avgMs: number; p50Ms: number; p95Ms: number; maxMs: number; samples: number };
  queue?: Record<'waiting' | 'active' | 'delayed' | 'failed' | 'completed', number>;
  recent?: GeminiCallEvent[];
  quotaDayTimezone?: string;
}

export interface GeminiFileRef {
  uri: string;
  mimeType: string;
}
