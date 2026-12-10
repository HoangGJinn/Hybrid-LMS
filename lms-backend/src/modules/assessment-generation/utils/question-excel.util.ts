import ExcelJS from 'exceljs';
import { applyBorders, setColumnWidths, styleHeaderRow } from '../../../shared/excel/workbook.util.js';
import { bloomForDifficulty, isValidDifficulty } from '../constants/difficulty-scale.constant.js';
import type { BloomLevel } from '../enums/bloom-level.enum.js';
import { QuestionType } from '../enums/question-type.enum.js';
import { countBlanks, findOptionProblem } from './question-draft.util.js';

export const MAX_IMPORT_ROWS = 500;
export const DEFAULT_IMPORT_DIFFICULTY = 3;
const SHEET_NAME = 'Questions';
const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Cột của file Excel; file export có đúng các cột này nên có thể import lại. */
export const QUESTION_COLUMNS = [
  { key: 'type', header: 'Type', width: 16 },
  { key: 'stem', header: 'Question', width: 60 },
  { key: 'code', header: 'Code', width: 40 },
  { key: 'language', header: 'Language', width: 12 },
  { key: 'a', header: 'Option A', width: 28 },
  { key: 'b', header: 'Option B', width: 28 },
  { key: 'c', header: 'Option C', width: 28 },
  { key: 'd', header: 'Option D', width: 28 },
  { key: 'correct', header: 'Correct', width: 10 },
  { key: 'difficulty', header: 'Difficulty', width: 11 },
  { key: 'explanation', header: 'Explanation', width: 50 },
] as const;

type ColumnKey = (typeof QUESTION_COLUMNS)[number]['key'];

export interface ExportableQuestion {
  readonly questionType: QuestionType;
  readonly stem: string;
  readonly codeSnippet: string | null;
  readonly codeLanguage: string | null;
  readonly difficulty: number;
  readonly explanation: string | null;
  readonly options: readonly { optionText: string; isCorrect: boolean; orderIndex: number }[];
}

export interface ImportRow {
  readonly row: number;
  readonly type: QuestionType;
  readonly stem: string;
  readonly codeSnippet: string | null;
  readonly codeLanguage: string | null;
  readonly options: readonly { text: string; isCorrect: boolean }[];
  readonly difficulty: number;
  readonly bloom: BloomLevel;
  readonly explanation: string | null;
}

export interface ParsedImport {
  readonly rows: ImportRow[];
  readonly errors: { row: number; reason: string }[];
  /** Số dòng có dữ liệu (không tính dòng tiêu đề và dòng trống). */
  readonly total: number;
}

const toBuffer = async (workbook: ExcelJS.Workbook): Promise<Buffer> => Buffer.from(await workbook.xlsx.writeBuffer());

const newSheet = (): { workbook: ExcelJS.Workbook; sheet: ExcelJS.Worksheet } => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(SHEET_NAME);
  sheet.addRow(QUESTION_COLUMNS.map((c) => c.header));
  styleHeaderRow(sheet.getRow(1));
  setColumnWidths(sheet, QUESTION_COLUMNS.map((c) => c.width));
  return { workbook, sheet };
};

const toCells = (q: ExportableQuestion): string[] => {
  const options = [...q.options].sort((a, b) => a.orderIndex - b.orderIndex);
  const correct = options.findIndex((o) => o.isCorrect);
  return [
    q.questionType,
    q.stem,
    q.codeSnippet ?? '',
    q.codeLanguage ?? '',
    ...LETTERS.map((_, i) => options[i]?.optionText ?? ''),
    correct >= 0 ? LETTERS[correct] : '',
    String(q.difficulty),
    q.explanation ?? '',
  ];
};

export const buildQuestionWorkbook = async (questions: readonly ExportableQuestion[]): Promise<Buffer> => {
  const { workbook, sheet } = newSheet();
  questions.forEach((q) => sheet.addRow(toCells(q)));
  wrap(sheet, questions.length);
  return toBuffer(workbook);
};

/** File mẫu: dòng tiêu đề và hai câu ví dụ (trắc nghiệm, điền khuyết code). */
export const buildQuestionTemplate = async (): Promise<Buffer> => {
  const samples: ExportableQuestion[] = [
    {
      questionType: QuestionType.MULTIPLE_CHOICE,
      stem: 'Thuật toán định thời nào cấp CPU cho tiến trình có thời gian chạy ngắn nhất trước?',
      codeSnippet: null,
      codeLanguage: null,
      difficulty: 2,
      explanation: 'SJF chọn tiến trình có burst time nhỏ nhất.',
      options: [
        { optionText: 'FCFS', isCorrect: false, orderIndex: 0 },
        { optionText: 'SJF', isCorrect: true, orderIndex: 1 },
        { optionText: 'Round Robin', isCorrect: false, orderIndex: 2 },
        { optionText: 'Priority', isCorrect: false, orderIndex: 3 },
      ],
    },
    {
      questionType: QuestionType.CODE_FILL,
      stem: 'Điền vào chỗ trống để vòng lặp chạy 10 lần.',
      codeSnippet: 'for (int i = 0; i < ____; i++) {}',
      codeLanguage: 'java',
      difficulty: 1,
      explanation: 'Điều kiện i < 10 cho đúng 10 lần lặp.',
      options: [
        { optionText: '10', isCorrect: true, orderIndex: 0 },
        { optionText: '9', isCorrect: false, orderIndex: 1 },
        { optionText: '11', isCorrect: false, orderIndex: 2 },
        { optionText: '1', isCorrect: false, orderIndex: 3 },
      ],
    },
  ];
  return buildQuestionWorkbook(samples);
};

const wrap = (sheet: ExcelJS.Worksheet, count: number): void => {
  if (count === 0) return;
  applyBorders(sheet, 2, count + 1, 1, QUESTION_COLUMNS.length);
  for (let r = 2; r <= count + 1; r++) {
    sheet.getRow(r).alignment = { vertical: 'top', wrapText: true };
  }
};

const cellText = (value: ExcelJS.CellValue): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  if ('richText' in value) return value.richText.map((part) => part.text).join('').trim();
  if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
  if ('text' in value) return String(value.text).trim();
  return '';
};

const parseType = (raw: string): QuestionType | null => {
  const v = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (v === '' || ['multiple_choice', 'mcq', 'mc', 'trac_nghiem'].includes(v)) return QuestionType.MULTIPLE_CHOICE;
  if (['code_fill', 'code', 'dien_khuyet_code'].includes(v)) return QuestionType.CODE_FILL;
  return null;
};

/** Ánh xạ tiêu đề cột (không phân biệt hoa thường) sang số cột; trả lỗi nếu thiếu cột bắt buộc. */
const mapHeaders = (sheet: ExcelJS.Worksheet): { ok: true; index: Record<ColumnKey, number> } | { ok: false; reason: string } => {
  const found = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, col) => found.set(cellText(cell.value).toLowerCase(), col));
  const index = {} as Record<ColumnKey, number>;
  const required: ColumnKey[] = ['stem', 'a', 'b', 'c', 'd', 'correct'];
  for (const column of QUESTION_COLUMNS) {
    const col = found.get(column.header.toLowerCase());
    if (col) index[column.key] = col;
    else if (required.includes(column.key)) return { ok: false, reason: `Thiếu cột "${column.header}"` };
  }
  return { ok: true, index };
};

const parseRow = (get: (key: ColumnKey) => string, row: number): ImportRow | string => {
  const type = parseType(get('type'));
  if (!type) return `Type không hợp lệ: "${get('type')}" (dùng multiple_choice hoặc code_fill)`;
  const stem = get('stem');
  if (stem.length < 5) return 'Câu hỏi quá ngắn hoặc để trống';
  const correct = get('correct').toUpperCase();
  const correctIndex = LETTERS.indexOf(correct as (typeof LETTERS)[number]);
  if (correctIndex < 0) return 'Cột Correct phải là A, B, C hoặc D';
  const options = (['a', 'b', 'c', 'd'] as const).map((k, i) => ({ text: get(k), isCorrect: i === correctIndex }));
  const problem = findOptionProblem(options);
  if (problem) return `Đáp án không hợp lệ: ${problem}`;
  const rawDifficulty = get('difficulty');
  const difficulty = rawDifficulty === '' ? DEFAULT_IMPORT_DIFFICULTY : Number(rawDifficulty);
  if (!isValidDifficulty(difficulty)) return 'Difficulty phải là số nguyên từ 1 đến 5';
  let codeSnippet: string | null = null;
  let codeLanguage: string | null = null;
  if (type === QuestionType.CODE_FILL) {
    codeSnippet = get('code');
    if (countBlanks(codeSnippet) !== 1) return 'Câu điền khuyết code phải có đúng 1 chỗ trống ____ trong cột Code';
    codeLanguage = get('language').toLowerCase().slice(0, 30) || null;
  }
  return {
    row,
    type,
    stem,
    codeSnippet,
    codeLanguage,
    options,
    difficulty,
    bloom: bloomForDifficulty(difficulty, null),
    explanation: get('explanation') || null,
  };
};

export const parseQuestionSheet = async (buffer: Buffer): Promise<ParsedImport> => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    return { rows: [], errors: [{ row: 0, reason: 'Không đọc được file Excel (.xlsx)' }], total: 0 };
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return { rows: [], errors: [{ row: 0, reason: 'File không có sheet nào' }], total: 0 };
  const headers = mapHeaders(sheet);
  if (!headers.ok) return { rows: [], errors: [{ row: 1, reason: headers.reason }], total: 0 };

  const rows: ImportRow[] = [];
  const errors: { row: number; reason: string }[] = [];
  let total = 0;
  for (let r = 2; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const get = (key: ColumnKey): string => (headers.index[key] ? cellText(excelRow.getCell(headers.index[key]).value) : '');
    if (QUESTION_COLUMNS.every((c) => get(c.key) === '')) continue;
    total++;
    if (total > MAX_IMPORT_ROWS) {
      errors.push({ row: r, reason: `Tối đa ${MAX_IMPORT_ROWS} câu mỗi lần import` });
      break;
    }
    const parsed = parseRow(get, r);
    if (typeof parsed === 'string') errors.push({ row: r, reason: parsed });
    else rows.push(parsed);
  }
  return { rows, errors, total };
};
