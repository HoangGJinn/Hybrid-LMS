/** A student's mastery on one knowledge component (0..1). `kcName` is not needed for historical rows. */
export interface MasteryInput {
  readonly studentId: string;
  readonly kcId: string;
  readonly kcName?: string;
  readonly pMastery: number;
}

export interface StudentMasteryStat {
  readonly studentId: string;
  /** Mean over the knowledge components the student has data for. */
  readonly mastery: number;
  readonly weakestKcName: string | null;
}

export interface KcMasteryStat {
  readonly kcId: string;
  readonly kcName: string;
  readonly avgMastery: number;
  /** Students below `atRiskBelow` on this knowledge component. */
  readonly weakStudentCount: number;
}

export interface ClassMasteryStat {
  /** Students that have mastery data, keyed by student id. */
  readonly students: Map<string, StudentMasteryStat>;
  /** Weakest first. */
  readonly kcs: KcMasteryStat[];
  /** Mean of the students' mastery; null when nobody has data. */
  readonly avgMastery: number | null;
  /** Lowest-mastery knowledge component, or null. */
  readonly weakestKcName: string | null;
}

/** Ratios go over the wire with 3 decimals (the UI shows whole percents). */
export const round3 = (value: number): number => Math.round(value * 1000) / 1000;

export const mean = (values: readonly number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * Collapses mastery rows of ONE class into per-student, per-knowledge-component and class-level figures.
 * Students without any row are not in the result: "no data yet" is not the same as "mastery 0".
 */
export const aggregateClassMastery = (
  rows: readonly MasteryInput[],
  atRiskBelow: number,
): ClassMasteryStat => {
  const byStudent = new Map<string, MasteryInput[]>();
  const byKc = new Map<string, { name: string; values: number[] }>();

  for (const row of rows) {
    const studentRows = byStudent.get(row.studentId);
    if (studentRows) studentRows.push(row);
    else byStudent.set(row.studentId, [row]);

    const kc = byKc.get(row.kcId);
    if (kc) kc.values.push(row.pMastery);
    else byKc.set(row.kcId, { name: row.kcName ?? '', values: [row.pMastery] });
  }

  const students = new Map<string, StudentMasteryStat>();
  for (const [studentId, studentRows] of byStudent) {
    const weakest = studentRows.reduce(
      (low, r) => (r.pMastery < low.pMastery ? r : low),
      studentRows[0],
    );
    students.set(studentId, {
      studentId,
      mastery: mean(studentRows.map((r) => r.pMastery)) ?? 0,
      weakestKcName: weakest.kcName ?? null,
    });
  }

  const kcs: KcMasteryStat[] = [...byKc.entries()]
    .map(([kcId, { name, values }]) => ({
      kcId,
      kcName: name,
      avgMastery: mean(values) ?? 0,
      weakStudentCount: values.filter((v) => v < atRiskBelow).length,
    }))
    .sort(
      (a, b) =>
        a.avgMastery - b.avgMastery || a.kcName.localeCompare(b.kcName),
    );

  return {
    students,
    kcs,
    avgMastery: mean([...students.values()].map((s) => s.mastery)),
    weakestKcName: kcs[0]?.kcName ?? null,
  };
};

/** `now - then` in ratio points, or null when either side has no data. */
export const masteryDelta = (
  now: number | null,
  then: number | null,
): number | null => (now === null || then === null ? null : round3(now - then));

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days since `lastSeenAt` (never negative), or null when the student has never been seen. */
export const daysSince = (lastSeenAt: Date | null, now: Date): number | null =>
  lastSeenAt === null
    ? null
    : Math.max(0, Math.floor((now.getTime() - new Date(lastSeenAt).getTime()) / DAY_MS));

/** Groups rows by `classId`. */
export const groupByClass = <T extends { readonly classId: string }>(
  rows: readonly T[],
): Map<string, T[]> => {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.classId);
    if (list) list.push(row);
    else map.set(row.classId, [row]);
  }
  return map;
};