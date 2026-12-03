export enum DocumentFileType {
  DOCX = 'docx',
  PDF = 'pdf',
  OTHER = 'other',
}

export const QUIZ_SOURCE_FILE_TYPES: readonly DocumentFileType[] = [
  DocumentFileType.DOCX,
  DocumentFileType.PDF,
];

export const isQuizSourceFileType = (type: DocumentFileType): boolean =>
  QUIZ_SOURCE_FILE_TYPES.includes(type);