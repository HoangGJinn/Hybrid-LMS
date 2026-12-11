import type { KcCourse, KcMastery } from '../types/mastery.types';

/** Filter value meaning "every course". */
export const ALL_COURSES = 'all';
/** Filter value for topics that no current course of the student covers any more. */
export const NO_COURSE = 'none';

export interface CourseOption {
  /** A course id, or {@link NO_COURSE}. */
  value: string;
  label: string;
  topicCount: number;
}

/** "CODE — Name", the same way the other class pickers label a class. */
export const courseLabel = (course: Pick<KcCourse, 'code' | 'name'>): string =>
  course.code ? `${course.code} — ${course.name}` : course.name;

/**
 * One option per course that has at least one practised topic, ordered by label.
 * A topic shared by several courses counts in each of them.
 * Topics without any course get a trailing {@link NO_COURSE} option, so they never become unreachable.
 */
export const courseOptions = (
  kcs: readonly KcMastery[],
  noCourseLabel = 'Other topics',
): CourseOption[] => {
  const byCourse = new Map<string, { course: KcCourse; count: number }>();
  let withoutCourse = 0;
  for (const kc of kcs) {
    if (kc.courses.length === 0) withoutCourse += 1;
    for (const course of kc.courses) {
      const entry = byCourse.get(course.id);
      if (entry) entry.count += 1;
      else byCourse.set(course.id, { course, count: 1 });
    }
  }
  const options: CourseOption[] = [...byCourse.values()]
    .map(({ course, count }) => ({ value: course.id, label: courseLabel(course), topicCount: count }))
    .sort((a, b) => a.label.localeCompare(b.label));
  if (withoutCourse > 0) {
    options.push({ value: NO_COURSE, label: noCourseLabel, topicCount: withoutCourse });
  }
  return options;
};

/** The topics of one course ({@link ALL_COURSES} keeps everything). */
export const filterByCourse = (kcs: readonly KcMastery[], course: string): KcMastery[] => {
  if (course === ALL_COURSES) return [...kcs];
  if (course === NO_COURSE) return kcs.filter((kc) => kc.courses.length === 0);
  return kcs.filter((kc) => kc.courses.some((c) => c.id === course));
};

/** Falls back to every course when the chosen one is gone (e.g. after the data refreshed). */
export const resolveCourse = (options: readonly CourseOption[], course: string): string =>
  course === ALL_COURSES || options.some((o) => o.value === course) ? course : ALL_COURSES;