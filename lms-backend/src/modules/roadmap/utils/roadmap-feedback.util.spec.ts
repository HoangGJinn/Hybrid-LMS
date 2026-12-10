import { describe, expect, it } from 'vitest';
import type { KcFeedbackView } from '../../mastery/types/feedback.type.js';
import type { RoadmapTopic, RoadmapTopicFeedback } from '../types/roadmap-topic.type.js';
import { buildRoadmapPrompt } from './roadmap-prompt.util.js';
import { preferFeedbackSegments, toRoadmapTopic } from './roadmap-topic.util.js';

const feedback: RoadmapTopicFeedback = {
  performanceLevel: 'WEAK',
  strengths: ['Nắm khái niệm cơ bản'],
  weakPoints: [{ label: 'Phân biệt FIFO và LIFO', detail: 'Hay chọn nhầm.', pages: [12, 13] }],
  answeredCount: 12,
  correctCount: 5,
  segmentIds: ['seg-weak'],
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

const topic = (kcId: string, withFeedback: boolean): RoadmapTopic => ({
  kcId,
  name: `Topic ${kcId}`,
  description: null,
  orderIndex: 0,
  prerequisiteKcIds: [],
  pMastery: 0.3,
  attemptsCount: 12,
  confident: true,
  level: 'weak',
  questionCount: 20,
  ...(withFeedback ? { feedback } : {}),
});

describe('buildRoadmapPrompt với nhận xét sau quiz', () => {
  const input = {
    subjectCode: 'CS101',
    subjectName: 'DSA',
    today: '2026-12-06',
    horizonDays: 14,
  };

  it('đưa điểm yếu, trang và độ cũ của nhận xét vào prompt cùng quy tắc sử dụng', () => {
    const prompt = buildRoadmapPrompt({ ...input, topics: [topic('kc-1', true)] });
    expect(prompt).toContain('Phân biệt FIFO và LIFO');
    expect(prompt).toContain('"pages":[12,13]');
    expect(prompt).toContain('"daysAgo":5');
    expect(prompt).toContain('"accuracy":0.417');
    expect(prompt).toContain('tuyệt đối không bịa trang');
  });

  it('không thêm quy tắc về feedback khi không topic nào có nhận xét', () => {
    const prompt = buildRoadmapPrompt({ ...input, topics: [topic('kc-1', false)] });
    expect(prompt).not.toContain('feedback.weakPoints');
    expect(prompt).not.toContain('"weakPoints"');
  });
});

describe('toRoadmapTopic', () => {
  const view: KcFeedbackView = {
    id: 'f-1',
    quizInstanceId: 'quiz-1',
    kcId: 'kc-1',
    summary: 'Tổng quan',
    strengths: ['A'],
    weakPoints: [{ label: 'L', detail: 'D', segmentIds: ['s1'], pages: [2] }],
    suggestions: ['S'],
    performanceLevel: 'AVERAGE',
    answeredCount: 10,
    correctCount: 6,
    segmentIds: ['s1'],
    createdAt: new Date('2026-12-01T00:00:00Z'),
  };
  const kc = { kcId: 'kc-1', name: 'KC', description: null, orderIndex: 0, prerequisiteKcIds: [], subjectId: 's' };

  it('chỉ có thuộc tính feedback khi sinh viên đã được nhận xét', () => {
    expect('feedback' in toRoadmapTopic(kc, undefined, 5)).toBe(false);
    const withFeedback = toRoadmapTopic(kc, undefined, 5, view);
    expect(withFeedback.feedback?.weakPoints).toEqual([{ label: 'L', detail: 'D', pages: [2] }]);
    expect(withFeedback.feedback?.segmentIds).toEqual(['s1']);
  });
});

describe('preferFeedbackSegments', () => {
  it('đặt đoạn do nhận xét chỉ ra lên trước, bỏ trùng và giữ tối đa 3 đoạn', () => {
    const merged = preferFeedbackSegments(
      new Map([
        ['kc-1', ['a', 'seg-weak', 'b']],
        ['kc-2', ['c']],
      ]),
      [topic('kc-1', true), topic('kc-2', false)],
    );
    expect(merged.get('kc-1')).toEqual(['seg-weak', 'a', 'b']);
    expect(merged.get('kc-2')).toEqual(['c']);
  });

  it('không đổi gì khi topic không có nhận xét', () => {
    const defaults = new Map([['kc-1', ['a']]]);
    expect(preferFeedbackSegments(defaults, [topic('kc-1', false)]).get('kc-1')).toEqual(['a']);
  });
});
