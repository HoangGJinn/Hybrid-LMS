import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { QuestionType } from '../enums/question-type.enum.js';
import { buildQuestionTemplate, buildQuestionWorkbook, parseQuestionSheet } from './question-excel.util.js';

const sheetBuffer = async (rows: (string | number)[][]): Promise<Buffer> => {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Q');
  rows.forEach((r) => sheet.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
};

const HEADER = ['Type', 'Question', 'Code', 'Language', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Difficulty', 'Explanation'];

describe('question excel', () => {
  it('the template imports without errors', async () => {
    const parsed = await parseQuestionSheet(await buildQuestionTemplate());
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[1].type).toBe(QuestionType.CODE_FILL);
  });

  it('an export can be imported back', async () => {
    const buffer = await buildQuestionWorkbook([
      {
        questionType: QuestionType.MULTIPLE_CHOICE,
        stem: 'Câu hỏi thử nghiệm?',
        codeSnippet: null,
        codeLanguage: null,
        difficulty: 4,
        explanation: 'Giải thích',
        options: ['a', 'b', 'c', 'd'].map((t, i) => ({ optionText: t, isCorrect: i === 2, orderIndex: i })),
      },
    ]);
    const { rows, errors } = await parseQuestionSheet(buffer);
    expect(errors).toEqual([]);
    expect(rows[0].options.findIndex((o) => o.isCorrect)).toBe(2);
    expect(rows[0].difficulty).toBe(4);
  });

  it('reports bad rows without dropping good ones', async () => {
    const buffer = await sheetBuffer([
      HEADER,
      ['', 'Câu hợp lệ nhé', '', '', 'a', 'b', 'c', 'd', 'A', '', ''],
      ['', 'Thiếu đáp án đúng', '', '', 'a', 'b', 'c', 'd', 'E', 3, ''],
      ['code_fill', 'Điền khuyết', 'x = 1', 'py', 'a', 'b', 'c', 'd', 'B', 3, ''],
      ['', 'Đáp án trùng nhau', '', '', 'a', 'a', 'c', 'd', 'A', 3, ''],
    ]);
    const { rows, errors, total } = await parseQuestionSheet(buffer);
    expect(total).toBe(4);
    expect(rows).toHaveLength(1);
    expect(rows[0].difficulty).toBe(3);
    expect(errors.map((e) => e.row)).toEqual([3, 4, 5]);
  });

  it('rejects a file without the required columns', async () => {
    const { errors } = await parseQuestionSheet(await sheetBuffer([['Foo', 'Bar'], ['1', '2']]));
    expect(errors[0].reason).toContain('Thiếu cột');
  });
});
