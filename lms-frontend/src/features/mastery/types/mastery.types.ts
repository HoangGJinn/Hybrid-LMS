// export interface KnowledgeComponent {
//   id: string;
//   name: string;
// }

// export interface KcMastery {
//   id: string;
//   kcId: string;
//   kcName: string;
//   pMastery: number;
//   attemptsCount: number;
//   lastUpdated: string;
//   nextReviewAt: string | null;
// }

// export interface SubjectCompetency {
//   id: string;
//   subjectId: string;
//   subjectName: string;
//   abilityScore: number;
//   quizzesTaken: number;
// }

export interface KnowledgeComponent {
  id: string;
  name: string;
}

/** The student's mastery (BKT p_know, 0..1) of one topic, with a short answer history for the trend. */
export interface KcMastery {
  id: string;
  kcId: string;
  kcName: string;
  pMastery: number;
  attemptsCount: number;
  correctCount: number;
  /** p_know after each of the latest answers, oldest first. */
  recentPoints: number[];
  /** Whether each of the latest answers was correct, same order as `recentPoints`. */
  recentResults: boolean[];
  lastUpdated: string;
  nextReviewAt: string | null;
}

/** One answer that changed the mastery of a topic. */
export interface KcHistoryEntry {
  answerId: string;
  answeredAt: string;
  isCorrect: boolean;
  pBefore: number;
  pAfter: number;
  /** Null when the question was deleted from the bank afterwards. */
  stem: string | null;
}

export interface ClassTopic {
  kcId: string;
  name: string;
}

export interface ClassMasteryCell {
  kcId: string;
  pMastery: number;
  attemptsCount: number;
}

export interface ClassMasteryStudent {
  id: string;
  studentCode: string;
  fullName: string;
  /** Only the topics the student has answered at least one question of. */
  cells: ClassMasteryCell[];
}

export interface ClassMastery {
  topics: ClassTopic[];
  students: ClassMasteryStudent[];
}

/** Legacy per-subject ability score; the backend no longer serves it but the roadmap mocks still use the type. */
export interface SubjectCompetency {
  id: string;
  subjectName: string;
  abilityScore: number;
  quizzesTaken: number;
}