/** Process columns map to assignments; test columns map to exams. */
export type GradeColumnKind = 'assignment' | 'quiz' | 'midterm';

export interface GradeColumnView {
  id: string;
  label: string;
  title: string;
  kind: GradeColumnKind;
  sectionId: string;
  sectionName: string;
}

export interface GradeRowView {
  studentId: string;
  studentCode: string;
  fullName: string;
  scores: Record<string, number | null>;
  processAvg: number | null;
  testAvg: number | null;
}

export interface GradebookSummaryView {
  studentCount: number;
  processAvg: number | null;
  testAvg: number | null;
  belowThresholdCount: number;
  threshold: number;
}

export interface GradebookView {
  classId: string;
  classCode: string;
  columns: GradeColumnView[];
  summary: GradebookSummaryView;
  rows: GradeRowView[];
  page: number;
  limit: number;
  total: number;
}

export interface GradeColumnDef extends GradeColumnView {
  order: number;
}

export interface GradeStudent {
  id: string;
  studentCode: string;
  fullName: string;
}

export interface GradeScoreRow {
  studentId: string;
  columnId: string;
  score: number | null;
}