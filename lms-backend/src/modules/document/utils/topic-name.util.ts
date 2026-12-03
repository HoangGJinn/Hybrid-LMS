const MAX_NAME_LENGTH = 250; // leaves room for the " (99)" suffix in the 255-char column

/** "Chuong_3 - Con tro.docx" -> "Chuong 3 - Con tro" */
export function deriveTopicName(title: string): string {
  const name = title
    .replace(/\.(docx?|pptx?|pdf)$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return name.length > 0 ? name : 'Topic mới';
}