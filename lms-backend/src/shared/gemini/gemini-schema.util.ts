import { z } from 'zod';

// Bỏ minItems/maxItems/minimum/maximum: các giới hạn này (nhất là khi lồng nhau)
// làm Gemini báo "constraint that has too many states for serving".
// Ràng buộc vẫn được Zod kiểm tra lại ở GeminiService.parseAndValidate.
const ALLOWED_KEYS = new Set([
  'type', 'format', 'description', 'nullable', 'enum', 'items', 'properties',
  'required', 'anyOf',
]);
const ALLOWED_FORMATS = new Set(['enum']);

const PASSTHROUGH_KEYS = new Set(['enum', 'required', 'description', 'nullable']);

/* eslint-disable @typescript-eslint/no-explicit-any */
function assignConvertedEntry(out: Record<string, any>, key: string, value: any): void {
  if (!ALLOWED_KEYS.has(key)) return;
  if (key === 'type') {
    out.type = String(value).toUpperCase();
    return;
  }
  if (key === 'properties') {
    out.properties = Object.fromEntries(
      Object.entries(value as object).map(([name, sub]) => [name, convert(sub)]),
    );
    return;
  }
  if (key === 'format') {
    if (ALLOWED_FORMATS.has(value as string)) out.format = value;
    return;
  }
  out[key] = PASSTHROUGH_KEYS.has(key) ? value : convert(value);
}

function convert(node: any): any {
  if (Array.isArray(node)) return node.map(convert);
  if (node === null || typeof node !== 'object') return node;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(node)) {
    assignConvertedEntry(out, k, v);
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