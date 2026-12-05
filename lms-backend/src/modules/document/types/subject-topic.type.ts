/** Một topic (KC) của môn học kèm các topic tiên quyết, dùng để lập lộ trình học. */
export interface SubjectTopicView {
  readonly kcId: string;
  readonly subjectId: string;
  readonly name: string;
  readonly description: string | null;
  readonly orderIndex: number;
  readonly prerequisiteKcIds: readonly string[];
}
