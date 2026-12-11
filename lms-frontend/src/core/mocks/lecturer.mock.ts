import type { KnowledgeComponent } from '@features/mastery';
import type { RosterStudent } from '@features/participants';

export const mockKnowledgeComponents: KnowledgeComponent[] = [
  { id: 'kc1', name: 'Requirements' },
  { id: 'kc2', name: 'Process Models' },
  { id: 'kc3', name: 'UML Modeling' },
  { id: 'kc4', name: 'Testing' },
  { id: 'kc5', name: 'Design Patterns' },
];

const names = [
  'Nguyen Van A',
  'Le Van E',
  'Pham Thi F',
  'Tran Minh G',
  'Hoang Thi H',
  'Vo Van I',
  'Dang Thi K',
  'Bui Van L',
];

export const mockRoster: RosterStudent[] = ['c1', 'c3'].flatMap((classId, ci) =>
  names.map((fullName, i) => {
    const avgMastery = Math.round(((i * 37 + ci * 13) % 90) + 10) / 100;
    return {
      id: `${classId}-stu-${i + 1}`,
      classId,
      studentCode: `2252${ci}${String(i + 1).padStart(3, '0')}`,
      fullName,
      email: `${fullName.toLowerCase().replace(/ /g, '.')}@university.edu`,
      avgScore: i === 5 ? null : Math.round((avgMastery * 8 + 2) * 10) / 10,
      avgMastery,
      submissionsDone: (i % 4) + 1,
      submissionsTotal: 4,
      atRisk: avgMastery < 0.35,
    };
  }),
);
