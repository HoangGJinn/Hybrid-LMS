import { BloomLevel } from '../enums/bloom-level.enum.js';

export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 5;

export interface DifficultyDescriptor {
  readonly level: number;
  /** Các mức Bloom chấp nhận được; phần tử cuối là mặc định khi mô hình gán không khớp. */
  readonly bloomLevels: readonly BloomLevel[];
  readonly label: string;
  readonly questionForm: string;
}

/** Thang độ khó 1–5 dùng chung cho prompt, kiểm tra kết quả và giao diện duyệt. */
export const DIFFICULTY_SCALE: readonly DifficultyDescriptor[] = [
  { level: 1, bloomLevels: [BloomLevel.REMEMBER], label: 'Nhớ', questionForm: 'Nhận biết định nghĩa, thuật ngữ' },
  {
    level: 2,
    bloomLevels: [BloomLevel.REMEMBER, BloomLevel.UNDERSTAND],
    label: 'Nhớ, hiểu',
    questionForm: 'Phân biệt khái niệm gần nhau',
  },
  { level: 3, bloomLevels: [BloomLevel.UNDERSTAND], label: 'Hiểu', questionForm: 'Giải thích, so sánh, suy luận trực tiếp' },
  { level: 4, bloomLevels: [BloomLevel.APPLY], label: 'Vận dụng', questionForm: 'Áp dụng vào tình huống cụ thể' },
  {
    level: 5,
    bloomLevels: [BloomLevel.ANALYZE],
    label: 'Phân tích',
    questionForm: 'Tình huống phức tạp, nhiều bước, chọn phương án tốt nhất',
  },
];

export const isValidDifficulty = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_DIFFICULTY && value <= MAX_DIFFICULTY;

/**
 * Mức Bloom lưu vào DB: giữ mức mô hình đề xuất nếu khớp thang, ngược lại lấy mức mặc định của độ khó.
 * Độ khó là nguồn sự thật, Bloom luôn phải nhất quán với nó.
 */
export const bloomForDifficulty = (difficulty: number, proposed?: BloomLevel | null): BloomLevel => {
  const descriptor = DIFFICULTY_SCALE.find((d) => d.level === difficulty) ?? DIFFICULTY_SCALE[0];
  if (proposed && descriptor.bloomLevels.includes(proposed)) return proposed;
  return descriptor.bloomLevels[descriptor.bloomLevels.length - 1];
};
