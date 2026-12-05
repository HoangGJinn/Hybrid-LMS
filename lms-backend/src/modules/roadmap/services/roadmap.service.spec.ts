import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SubjectTopicView } from '../../document/types/subject-topic.type.js';
import type { KcMasteryPoint } from '../../mastery/facades/mastery.facade.js';
import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';
import { RoadmapService } from './roadmap.service.js';

const STUDENT = 'student-1';
const SUBJECT = 'subject-1';

const topic = (kcId: string): SubjectTopicView => ({
  kcId,
  subjectId: SUBJECT,
  name: `Topic ${kcId}`,
  description: null,
  orderIndex: 0,
  prerequisiteKcIds: [],
});

const point = (pMastery: number): KcMasteryPoint => ({
  pMastery,
  attemptsCount: 5,
  level: pMastery < 0.4 ? 'weak' : pMastery < 0.7 ? 'developing' : 'strong',
  confident: true,
});

const feedbackFor = (kcId: string): KcFeedbackView => ({
  id: `fb-${kcId}`,
  quizInstanceId: 'quiz-1',
  kcId,
  summary: 'Tổng quan',
  strengths: [],
  weakPoints: [{ label: 'Nhầm FIFO và LIFO', detail: 'Hay chọn sai.', segmentIds: ['seg-1'], pages: [12] }],
  suggestions: [],
  performanceLevel: 'WEAK',
  answeredCount: 10,
  correctCount: 4,
  segmentIds: ['seg-1'],
  createdAt: new Date(),
});

function build(opts: {
  topics: SubjectTopicView[];
  bank: Record<string, number>;
  mastery?: Record<string, number>;
  feedback?: string[];
}) {
  const run = vi.fn().mockRejectedValue(new Error('stop after prompt'));
  const getTopSegmentIds = vi.fn().mockResolvedValue(new Map());
  const service = new RoadmapService(
    { findOne: vi.fn().mockResolvedValue(null), find: vi.fn().mockResolvedValue([]) } as never,
    { find: vi.fn().mockResolvedValue([]) } as never,
    {} as never,
    {
      getClassesByStudent: vi
        .fn()
        .mockResolvedValue([{ subjectId: SUBJECT, subjectCode: 'CS101', subjectName: 'DSA' }]),
    } as never,
    { getSubjectTopics: vi.fn().mockResolvedValue(opts.topics), getTopSegmentIds } as never,
    {
      getMasteryByKc: vi
        .fn()
        .mockResolvedValue(new Map(Object.entries(opts.mastery ?? {}).map(([k, p]) => [k, point(p)]))),
      getLatestFeedbackByKc: vi
        .fn()
        .mockResolvedValue(new Map((opts.feedback ?? []).map((kcId) => [kcId, feedbackFor(kcId)]))),
    } as never,
    { countApprovedByKc: vi.fn().mockResolvedValue(new Map(Object.entries(opts.bank))) } as never,
    { run } as never,
  );
  return { service, run };
}

describe('RoadmapService.generate – nhận xét sau quiz', () => {
  it('đưa nhận xét sau quiz của topic vào prompt cùng với BKT', async () => {
    const { service, run } = build({
      topics: [topic('with-feedback'), topic('plain')],
      bank: { 'with-feedback': 7, plain: 7 },
      mastery: { 'with-feedback': 0.3, plain: 0.3 },
      feedback: ['with-feedback'],
    });

    await expect(service.generate(STUDENT, SUBJECT)).rejects.toThrow();

    const prompt = run.mock.calls[0][1] as string;
    expect(prompt).toContain('Nhầm FIFO và LIFO');
    expect(prompt).toContain('"pages":[12]');
    expect(prompt.match(/Nhầm FIFO và LIFO/g)).toHaveLength(1);
  });
});

describe('RoadmapService.generate – chỉ lập lộ trình cho topic đã có ngân hàng câu hỏi', () => {
  it('chỉ gửi cho LLM những topic có câu hỏi đã duyệt', async () => {
    const { service, run } = build({
      topics: [topic('with-bank'), topic('no-bank'), topic('empty-bank')],
      bank: { 'with-bank': 7, 'empty-bank': 0 },
      mastery: { 'with-bank': 0.3, 'no-bank': 0.2 },
    });

    await expect(service.generate(STUDENT, SUBJECT)).rejects.toThrow();

    expect(run).toHaveBeenCalledTimes(1);
    const prompt = run.mock.calls[0][1] as string;
    expect(prompt).toContain('"kcId":"with-bank"');
    expect(prompt).toContain('"questionCount":7');
    expect(prompt).not.toContain('no-bank');
    expect(prompt).not.toContain('empty-bank');
  });

  it('báo lỗi rõ ràng và không gọi LLM khi chưa topic nào có ngân hàng câu hỏi', async () => {
    const { service, run } = build({ topics: [topic('a'), topic('b')], bank: {}, mastery: { a: 0.2 } });

    await expect(service.generate(STUDENT, SUBJECT)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.generate(STUDENT, SUBJECT)).rejects.toThrow(/ngân hàng câu hỏi/);
    expect(run).not.toHaveBeenCalled();
  });

  it('báo môn chưa có topic nào khi môn không có topic', async () => {
    const { service, run } = build({ topics: [], bank: {} });

    await expect(service.generate(STUDENT, SUBJECT)).rejects.toThrow(/chưa có topic/);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('RoadmapService.listMine', () => {
  it('trả số câu hỏi từng topic và số topic có thể đưa vào lộ trình', async () => {
    const { service } = build({
      topics: [topic('a'), topic('b'), topic('c')],
      bank: { a: 4, c: 9 },
      mastery: { a: 0.5 },
    });

    const [subject] = await service.listMine(STUDENT);

    expect(subject.topicCount).toBe(3);
    expect(subject.plannableTopicCount).toBe(2);
    expect(Object.fromEntries(subject.topics.map((t) => [t.kcId, t.questionCount]))).toEqual({ a: 4, b: 0, c: 9 });
    expect(subject.roadmap).toBeNull();
  });
});
