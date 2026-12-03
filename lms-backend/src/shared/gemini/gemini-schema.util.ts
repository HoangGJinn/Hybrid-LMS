import { z } from 'zod';

const ALLOWED_KEYS = new Set([
  'type', 'format', 'description', 'nullable', 'enum', 'items', 'properties',
  'required', 'minItems', 'maxItems', 'minimum', 'maximum', 'anyOf',
]);
const ALLOWED_FORMATS = new Set(['int32', 'int64', 'float', 'double', 'enum', 'date-time']);

/* eslint-disable @typescript-eslint/no-explicit-any */
function convert(node: any): any {
  if (Array.isArray(node)) return node.map(convert);
  if (node === null || typeof node !== 'object') return node;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(node)) {
    if (!ALLOWED_KEYS.has(k)) continue;
    if (k === 'type') out.type = String(v).toUpperCase();
    else if (k === 'properties') {
      out.properties = Object.fromEntries(
        Object.entries(v as object).map(([name, sub]) => [name, convert(sub)]),
      );
    } else if (k === 'minimum' || k === 'maximum') {
      // zod xuất giới hạn safe-integer rất lớn cho số nguyên; Gemini không cần.
      if (Math.abs(v as number) <= 2 ** 31) out[k] = v;
    } else if (k === 'format') {
      if (ALLOWED_FORMATS.has(v as string)) out.format = v;
    } else if (['enum', 'required', 'description', 'nullable'].includes(k)) out[k] = v;
    else out[k] = convert(v); // items, anyOf
  }
  if (out.type === 'OBJECT' && out.properties) {
    out.propertyOrdering = Object.keys(out.properties);
  }
  return out;
}

/** Zod là nguồn sự thật duy nhất: sinh responseSchema (tập con OpenAPI của Gemini) từ Zod schema. */
export function toGeminiSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'output' });
  return convert(json);
}
