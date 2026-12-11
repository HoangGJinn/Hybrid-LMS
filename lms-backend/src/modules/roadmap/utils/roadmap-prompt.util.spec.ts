import { describe, expect, it } from 'vitest';
import type { RoadmapTopic } from '../types/roadmap-topic.type.js';
import { buildRoadmapPrompt } from './roadmap-prompt.util.js';
import { pickRoadmapTopics } from './roadmap-topic.util.js';

const topic = (kcId: string, level: RoadmapTopic['level'], pMastery: number | null, orderIndex = 0): RoadmapTopic => ({
  kcId,
  name: `Topic ${kcId}`,
  description: null,
  orderIndex,
  prerequisiteKcIds: [],
  pMastery,
  attemptsCount: 0,
  confident: false,
  level,
  questionCount: 8,
});

describe('buildRoadmapPrompt', () => {
  it('đưa môn, ngày, số ngày và dữ liệu mastery vào prompt', () => {
    const prompt = buildRoadmapPrompt({
      subjectCode: 'CS101',
      subjectName: 'Cấu trúc dữ liệu',
      today: '2026-12-05',
      horizonDays: 21,
      topics: [topic('kc-1', 'weak', 0.123456), topic('kc-2', 'untouched', null)],
    });
    expect(prompt).toContain('2026-12-05');
    expect(prompt).toContain('Cấu trúc dữ liệu');
    expect(prompt).toContain('21 ngày');
    expect(prompt).toContain('"kcId":"kc-1"');
    expect(prompt).toContain('"mastery":0.123');
    expect(prompt).toContain('"mastery":null');
  });

  it('đưa số câu hỏi có sẵn của từng topic và ràng buộc số câu luyện tập vào prompt', () => {
    const prompt = buildRoadmapPrompt({
      subjectCode: 'CS101',
      subjectName: 'DSA',
      today: '2026-12-05',
      horizonDays: 14,
      topics: [{ ...topic('kc-1', 'weak', 0.2), questionCount: 12 }],
    });
    expect(prompt).toContain('"questionCount":12');
    expect(prompt).toContain('không được yêu cầu làm nhiều câu hơn questionCount');
  });

  it('chỉ giữ topic tiên quyết nằm trong danh sách và không chứa định danh sinh viên', () => {
    const prompt = buildRoadmapPrompt({
      subjectCode: 'CS101',
      subjectName: 'DSA',
      today: '2026-12-05',
      horizonDays: 14,
      topics: [{ ...topic('b', 'weak', 0.2), prerequisiteKcIds: ['a', 'ngoai-danh-sach'] }, topic('a', 'strong', 0.9)],
    });
    expect(prompt).toContain('"prerequisiteKcIds":["a"]');
    expect(prompt).not.toContain('ngoai-danh-sach');
  });
});

describe('pickRoadmapTopics', () => {
  it('giữ nguyên khi số topic không vượt giới hạn', () => {
    const topics = [topic('a', 'strong', 0.9), topic('b', 'weak', 0.1)];
    expect(pickRoadmapTopics(topics, 5)).toEqual(topics);
  });

  it('khi vượt giới hạn thì loại topic vững trước và giữ thứ tự trong môn', () => {
    const topics = [
      topic('s', 'strong', 0.95, 0),
      topic('w', 'weak', 0.1, 1),
      topic('d', 'developing', 0.5, 2),
      topic('u', 'untouched', null, 3),
    ];
    expect(pickRoadmapTopics(topics, 3).map((t) => t.kcId)).toEqual(['w', 'd', 'u']);
  });
});
