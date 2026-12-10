import { describe, expect, it } from 'vitest';
import { dateOnly, hasMasteryShifted } from './roadmap-view.util.js';

describe('hasMasteryShifted', () => {
  it('false khi mastery gần như không đổi', () => {
    expect(hasMasteryShifted({ a: 0.5 }, new Map([['a', 0.55]]))).toBe(false);
  });
  it('true khi một topic đổi từ 0.1 trở lên', () => {
    expect(hasMasteryShifted({ a: 0.5 }, new Map([['a', 0.62]]))).toBe(true);
  });
  it('true khi có topic mới được làm sau khi sinh lộ trình', () => {
    expect(hasMasteryShifted({ a: 0.5 }, new Map([['a', 0.5], ['b', 0.3]]))).toBe(true);
  });
  it('coi lộ trình chưa có số liệu là rỗng', () => {
    expect(hasMasteryShifted(null, new Map())).toBe(false);
    expect(hasMasteryShifted(null, new Map([['a', 0.3]]))).toBe(true);
  });
});

describe('dateOnly', () => {
  it('cắt chuỗi ngày và định dạng Date theo giờ địa phương', () => {
    expect(dateOnly('2026-12-19')).toBe('2026-12-19');
    expect(dateOnly(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(dateOnly(null)).toBeNull();
  });
});
