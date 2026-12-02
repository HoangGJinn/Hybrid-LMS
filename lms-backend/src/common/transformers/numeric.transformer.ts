import { ValueTransformer } from 'typeorm';

/**
 * Postgres trả cột `numeric` về dạng string. Không có transformer này thì
 * `pMastery + 0.1` sẽ thành nối chuỗi ("0.5000.1") và công thức BKT sai.
 * Đặt tại: src/common/transformers/numeric.transformer.ts
 */
export const numericTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : parseFloat(value),
};