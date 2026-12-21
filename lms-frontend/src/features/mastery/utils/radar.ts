import type { KcMastery } from '../types/mastery.types';
import { MIN_CONFIDENT_ATTEMPTS, toPercent } from './mastery-level';

/** A radar needs 3 axes to form a shape; beyond 12 the topic labels collide. */
export const RADAR_MIN_TOPICS = 3;
export const RADAR_MAX_TOPICS = 12;

export interface RadarPoint {
  /** 1-based axis number, used instead of the name where there is no room for it. */
  index: number;
  name: string;
  /** Mastery in percent. */
  value: number;
  attempts: number;
  /** Too few answers for the estimate to be trusted. */
  lowData: boolean;
}

export const toRadarPoints = (kcs: readonly KcMastery[]): RadarPoint[] =>
  kcs.map((k, i) => ({
    index: i + 1,
    name: k.kcName,
    value: toPercent(k.pMastery),
    attempts: k.attemptsCount,
    lowData: k.attemptsCount < MIN_CONFIDENT_ATTEMPTS,
  }));

/** Why the radar cannot be drawn for this selection, or null when it can. */
export const radarBlocker = (topicCount: number, mixesCourses: boolean): string | null => {
  if (mixesCourses) return 'Choose a course to see its radar.';
  if (topicCount < RADAR_MIN_TOPICS) {
    return `The radar needs at least ${RADAR_MIN_TOPICS} practised topics.`;
  }
  if (topicCount > RADAR_MAX_TOPICS) {
    return `The radar shows up to ${RADAR_MAX_TOPICS} topics. Use the list below instead.`;
  }
  return null;
};