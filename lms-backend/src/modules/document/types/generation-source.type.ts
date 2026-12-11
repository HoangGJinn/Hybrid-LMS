/** Thông tin tối thiểu để module khác sinh câu hỏi từ một tài liệu; không lộ entity gốc. */
export interface GenerationSource {
  readonly documentId: string;
  readonly kcId: string;
  readonly title: string;
  readonly fileId: string;
}
