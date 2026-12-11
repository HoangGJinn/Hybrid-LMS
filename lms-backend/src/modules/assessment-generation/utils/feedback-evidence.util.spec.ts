import { describe, expect, it } from 'vitest';
import {
  buildEvidenceGroups,
  clipText,
  computeTrend,
  expandPages,
  resolveWeakPoints,
  type AnsweredRow,
} from './feedback-evidence.util.js';

let counter = 0;
const row = (segmentId: string | null, isCorrect: boolean, extra: Partial<AnsweredRow> = {}): AnsweredRow => {
  counter += 1;
  return {
    questionId: `q-${counter}`,
    stem: `Câu hỏi ${counter}`,
    isCorrect,
    chosenText: 'chọn',
    correctText: 'đúng',
    explanation: null,
    segmentId,
    heading: segmentId ? `Mục ${segmentId}` : null,
    pageFrom: segmentId === 'a' ? 3 : segmentId === 'b' ? 10 : null,
    pageTo: segmentId === 'a' ? 4 : segmentId === 'b' ? 10 : null,
    ...extra,
  };
};

describe('buildEvidenceGroups', () => {
  it('chỉ giữ nhóm có câu sai và xếp nhóm sai nhiều nhất lên trước', () => {
    const groups = buildEvidenceGroups([
      row('a', false),
      row('a', true),
      row('b', false),
      row('b', false),
      row('b', false),
      row('c', true),
    ]);
    expect(groups.map((g) => g.segmentId)).toEqual(['b', 'a']);
    expect(groups.map((g) => g.ref)).toEqual(['g1', 'g2']);
    expect(groups[0]).toMatchObject({ wrongCount: 3, total: 3, pages: [10] });
    expect(groups[1]).toMatchObject({ wrongCount: 1, total: 2, pages: [3, 4] });
  });

  it('gom câu không có đoạn nguồn vào một nhóm riêng, không có trang', () => {
    const groups = buildEvidenceGroups([row(null, false), row(null, false)]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ segmentId: null, heading: null, pages: [], wrongCount: 2 });
  });

  it('mỗi nhóm có ít nhất một câu sai và tổng số câu sai không vượt ngân sách', () => {
    const rows = [
      ...Array.from({ length: 6 }, () => row('a', false)),
      ...Array.from({ length: 6 }, () => row('b', false)),
      row('c', false),
    ];
    const groups = buildEvidenceGroups(rows, 5, 5);
    expect(groups.every((g) => g.wrongQuestions.length >= 1)).toBe(true);
    expect(groups.reduce((sum, g) => sum + g.wrongQuestions.length, 0)).toBe(5);
  });

  it('giới hạn số nhóm', () => {
    const rows = ['a', 'b', 'c', 'd'].map((id) => row(id, false));
    expect(buildEvidenceGroups(rows, 2)).toHaveLength(2);
  });

  it('trả mảng rỗng khi không có câu sai', () => {
    expect(buildEvidenceGroups([row('a', true), row('b', true)])).toEqual([]);
  });
});

describe('computeTrend', () => {
  const sequence = (...results: boolean[]) => results.map((ok) => row('a', ok));

  it('unknown khi quá ít câu', () => {
    expect(computeTrend(sequence(true, false, true))).toBe('unknown');
  });

  it('improving khi nửa sau đúng nhiều hơn nửa đầu', () => {
    expect(computeTrend(sequence(false, false, false, true, true, true))).toBe('improving');
  });

  it('declining khi nửa sau đúng ít hơn nửa đầu', () => {
    expect(computeTrend(sequence(true, true, true, false, false, false))).toBe('declining');
  });

  it('stable khi chênh lệch nhỏ', () => {
    expect(computeTrend(sequence(true, false, true, true, false, true))).toBe('stable');
  });
});

describe('resolveWeakPoints', () => {
  const groups = buildEvidenceGroups([row('a', false), row('b', false), row('b', false)]);

  it('gắn đoạn và trang từ các nhóm được tham chiếu, bỏ trang trùng', () => {
    const points = resolveWeakPoints(
      [{ label: ' Phân biệt A và B ', detail: 'Hay nhầm.', refs: ['g1', 'g2', 'g1'] }],
      groups,
    );
    expect(points).toEqual([
      { label: 'Phân biệt A và B', detail: 'Hay nhầm.', segmentIds: ['b', 'a'], pages: [3, 4, 10] },
    ]);
  });

  it('bỏ điểm yếu không tham chiếu nhóm hợp lệ nào', () => {
    const points = resolveWeakPoints(
      [
        { label: 'Bịa', detail: '...', refs: ['g99'] },
        { label: 'Không ref', detail: '...', refs: [] },
        { label: 'Có căn cứ', detail: '...', refs: ['g1'] },
      ],
      groups,
    );
    expect(points.map((p) => p.label)).toEqual(['Có căn cứ']);
  });
});

describe('helpers', () => {
  it('expandPages mở khoảng trang và giới hạn độ dài', () => {
    expect(expandPages(3, 5)).toEqual([3, 4, 5]);
    expect(expandPages(7, null)).toEqual([7]);
    expect(expandPages(null, null)).toEqual([]);
    expect(expandPages(1, 100)).toHaveLength(10);
  });

  it('clipText gộp khoảng trắng và cắt chuỗi dài', () => {
    expect(clipText('  a \n b  ')).toBe('a b');
    expect(clipText('x'.repeat(400))?.length).toBe(280);
    expect(clipText(null)).toBeNull();
  });
});
