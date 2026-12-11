import { MasteryBar, masteryLevel, toPercent } from '@features/mastery';
import type { SubjectTopicMastery } from '../types/roadmap.types';

/** Mastery of every topic of the subject: what the roadmap is generated from. */
export const MasteryOverview = ({ topics }: { topics: readonly SubjectTopicMastery[] }) => (
  <section className="rounded-lg border bg-card p-5">
    <h3 className="m-0 text-base font-semibold">Mastery by topic</h3>
    <p className="m-0 mb-3 mt-1 text-xs text-muted-foreground">
      Only topics with a question bank are planned in the roadmap.
    </p>
    {topics.length === 0 ? (
      <p className="m-0 text-sm text-muted-foreground">This subject has no topics yet.</p>
    ) : (
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {[...topics]
          .sort((a, b) => (a.pMastery ?? -1) - (b.pMastery ?? -1))
          .map((t) => {
            const level = t.pMastery === null ? null : masteryLevel(t.pMastery);
            return (
              <li key={t.kcId}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{t.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t.pMastery === null
                      ? 'Not practised'
                      : `${toPercent(t.pMastery)}% · ${level?.label ?? ''}`}
                  </span>
                </div>
                {t.questionCount === 0 && (
                  <p className="m-0 mb-1 text-xs text-muted-foreground">
                    No questions yet · not in the roadmap
                  </p>
                )}
                <MasteryBar value={t.pMastery ?? 0} label={`${t.name} mastery`} />
              </li>
            );
          })}
      </ul>
    )}
  </section>
);
