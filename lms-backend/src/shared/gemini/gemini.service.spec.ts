import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { GeminiRateLimitError, GeminiPermanentError } from './gemini.errors.js';
import { GeminiService } from './gemini.service.js';
import { toGeminiSchema } from './gemini-schema.util.js';
import { GeneratedQuestionsSchema } from './schemas/question.schema.js';

const cfg = {
  apiKey: 'k', model: 'test-model', baseUrl: 'http://x', timeoutMs: 1000,
  maxRetries: 2, backoffBaseMs: 1, backoffMaxMs: 2,
} as never;
const metrics = { record: vi.fn(), recordInvalid: vi.fn() } as never;
const Schema = z.object({ a: z.number().int().min(0), b: z.enum(['X', 'Y']) });

const ok = (obj: unknown) => ({
  ok: true, status: 200, headers: new Headers(),
  json: async () => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 2, totalTokenCount: 17 },
  }),
});
const fail = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => ({
  ok: false, status, headers: new Headers(headers), json: async () => body,
});

describe('GeminiService.callJson', () => {
  let svc: GeminiService;
  beforeEach(() => {
    vi.restoreAllMocks();
    (metrics as { record: ReturnType<typeof vi.fn> }).record.mockClear();
    svc = new GeminiService(cfg, metrics);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gửi responseMimeType + responseSchema và validate kết quả', async () => {
    const f = vi.fn().mockResolvedValue(ok({ a: 1, b: 'X' }));
    vi.stubGlobal('fetch', f);
    await expect(svc.callJson('hi', Schema, { kind: 'question' })).resolves.toEqual({ a: 1, b: 'X' });
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.type).toBe('OBJECT');
    expect(f.mock.calls[0][0]).toContain('test-model:generateContent');
    const ev = (metrics as { record: ReturnType<typeof vi.fn> }).record.mock.calls[0][0];
    expect(ev).toMatchObject({ kind: 'question', status: 200, totalTokens: 17, thoughtsTokens: 2, ok: true });
  });

  it('retry có backoff khi 503 rồi thành công', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok({ a: 2, b: 'Y' }));
    vi.stubGlobal('fetch', f);
    await expect(svc.callJson('hi', Schema)).resolves.toEqual({ a: 2, b: 'Y' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('JSON sai schema bị retry, hết lượt thì ném lỗi', async () => {
    const f = vi.fn().mockResolvedValue(ok({ a: -1, b: 'Z' }));
    vi.stubGlobal('fetch', f);
    await expect(svc.callJson('hi', Schema)).rejects.toThrow(/sai schema/);
    expect(f).toHaveBeenCalledTimes(3); // 1 + maxRetries
  });

  it('429 ném GeminiRateLimitError kèm retryDelay, không retry trong service', async () => {
    const body = { error: { message: 'quota', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }] } };
    const f = vi.fn().mockResolvedValue(fail(429, body));
    vi.stubGlobal('fetch', f);
    const err = await svc.callJson('hi', Schema).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiRateLimitError);
    expect(err.retryAfterMs).toBe(12_000);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('400/403 là lỗi vĩnh viễn, không retry', async () => {
    const f = vi.fn().mockResolvedValue(fail(403, { error: { message: 'denied' } }));
    vi.stubGlobal('fetch', f);
    await expect(svc.callJson('hi', Schema)).rejects.toBeInstanceOf(GeminiPermanentError);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('toGeminiSchema', () => {
  it('chỉ giữ từ khoá Gemini hỗ trợ và viết hoa type', () => {
    const s = toGeminiSchema(GeneratedQuestionsSchema) as any;
    expect(s.type).toBe('OBJECT');
    expect(s.properties.questions.type).toBe('ARRAY');
    const q = s.properties.questions.items;
    expect(q.properties.difficulty.enum).toEqual(['EASY', 'MEDIUM', 'HARD']);
    expect(q.propertyOrdering).toContain('content');
    expect(JSON.stringify(s)).not.toMatch(/additionalProperties|\$schema/);
  });
  it('Zod refine: chỉ chấp nhận đúng 1 đáp án đúng', () => {
    const base = { content: 'Câu hỏi?', difficulty: 'EASY', explanation: 'x' };
    const two = { ...base, options: [{ text: 'a', isCorrect: true }, { text: 'b', isCorrect: true }] };
    expect(GeneratedQuestionsSchema.safeParse({ questions: [two] }).success).toBe(false);
  });
});
