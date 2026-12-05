export type TopicLevel = 'weak' | 'developing' | 'strong' | 'untouched';

/** Một topic của môn học cùng mức thành thạo hiện tại của sinh viên, đầu vào để lập lộ trình. */
export interface RoadmapTopic {
  readonly kcId: string;
  readonly name: string;
  readonly description: string | null;
  readonly orderIndex: number;
  readonly prerequisiteKcIds: readonly string[];
  /** p_know của BKT (0..1); null khi sinh viên chưa làm câu nào. */
  readonly pMastery: number | null;
  readonly attemptsCount: number;
  readonly confident: boolean;
  readonly level: TopicLevel;
  /** Số câu đã duyệt trong ngân hàng câu hỏi của topic; 0 = chưa có ngân hàng, không đưa vào lộ trình. */
  readonly questionCount: number;
}

/** Số topic tối đa đưa vào một lần sinh (khớp giới hạn số bước của schema). */
export const MAX_ROADMAP_TOPICS = 30;
export const DEFAULT_HORIZON_DAYS = 14;
export const MIN_HORIZON_DAYS = 7;
export const MAX_HORIZON_DAYS = 60;
