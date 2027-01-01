import { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL returns `numeric` columns as strings; convert them to numbers
 * so arithmetic (e.g. BKT mastery updates) does not concatenate strings.
 */
export const numericTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : parseFloat(value),
};