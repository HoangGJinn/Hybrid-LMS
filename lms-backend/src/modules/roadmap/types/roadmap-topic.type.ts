export type TopicLevel = 'weak' | 'developing' | 'strong' | 'untouched';

/** Điểm yếu cụ thể trong nhận xét sau quiz, kèm trang tài liệu cần đọc lại. */
export interface RoadmapTopicWeakPoint {
  readonly label: string;
  readonly detail: string;
  readonly pages: readonly number[];
}

/** Nhận xét sau quiz mới nhất của topic: căn cứ bổ sung cho BKT để lộ trình nêu đúng điểm yếu trong chương. */
export interface RoadmapTopicFeedback {
  readonly performanceLevel: string | null;
  readonly strengths: readonly string[];
  readonly weakPoints: readonly RoadmapTopicWeakPoint[];
  readonly answeredCount: number;
  readonly correctCount: number;
  /** Đoạn tài liệu nên đọc lại, ưu tiên hơn đoạn chọn theo độ liên quan khi gắn tài liệu cho bước lộ trình. */
  readonly segmentIds: readonly string[];
  readonly createdAt: Date;
}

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
  /** Chỉ có khi sinh viên đã được nhận xét sau quiz ở topic này. */
  readonly feedback?: RoadmapTopicFeedback;
}

/** Số topic tối đa đưa vào một lần sinh (khớp giới hạn số bước của schema). */
export const MAX_ROADMAP_TOPICS = 30;
export const DEFAULT_HORIZON_DAYS = 14;
export const MIN_HORIZON_DAYS = 7;
export const MAX_HORIZON_DAYS = 60;
