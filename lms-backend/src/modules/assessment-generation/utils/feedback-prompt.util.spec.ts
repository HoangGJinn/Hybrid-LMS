import { describe, expect, it } from 'vitest';
import { buildEvidenceGroups, type AnsweredRow } from './feedback-evidence.util.js';
import { buildFeedbackPrompt } from './feedback-prompt.util.js';

const wrongRow: AnsweredRow = {
  questionId: 'q-1',
  stem: 'Stack khác queue ở điểm nào?',
  isCorrect: false,
  chosenText: 'FIFO',
  correctText: 'LIFO',
  explanation: 'Stack lấy phần tử vào sau ra trước.',
  segmentId: 'seg-1',
  heading: 'Ngăn xếp',
  pageFrom: 12,
  pageTo: 13,
};

describe('buildFeedbackPrompt', () => {
  const groups = buildEvidenceGroups([wrongRow]);

  it('đưa số liệu đã tính sẵn và nhóm bằng chứng vào prompt', () => {
    const prompt = buildFeedbackPrompt({
      topicName: 'Chương 3: Stack và Queue',
      pMastery: 0.31234,
      level: 'weak',
      answeredCount: 12,
      correctCount: 6,
      trend: 'improving',
      groups,
      previousWeakPoints: [],
    });
    expect(prompt).toContain('Chương 3: Stack và Queue');
    expect(prompt).toContain('"accuracy":0.5');
    expect(prompt).toContain('"mastery":0.312');
    expect(prompt).toContain('"trend":"improving"');
    expect(prompt).toContain('"ref":"g1"');
    expect(prompt).toContain('"pages":[12,13]');
    expect(prompt).toContain('"correct":"LIFO"');
    expect(prompt).toContain('lần nhận xét đầu tiên');
  });

  it('nhắc điểm yếu của lần trước khi có', () => {
    const prompt = buildFeedbackPrompt({
      topicName: 'Chương 3',
      pMastery: null,
      level: null,
      answeredCount: 10,
      correctCount: 4,
      trend: 'unknown',
      groups,
      previousWeakPoints: ['Phân biệt FIFO và LIFO'],
    });
    expect(prompt).toContain('Phân biệt FIFO và LIFO');
    expect(prompt).toContain('"mastery":null');
    expect(prompt).not.toContain('lần nhận xét đầu tiên');
  });
});
